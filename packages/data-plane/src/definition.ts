/**
 * The erasure workflow as Amazon States Language (journey.md §13), a Standard
 * state machine. Waits for evidence use task tokens, so nothing polls and no
 * Lambda runs while a handler works. Per handler:
 *
 *   Deliver (signed webhook) ──wait for evidence until the reminder date──▶ done
 *        │ timeout or delivery failure
 *        ▼
 *   Escalate (email the operator) → Remind (re-deliver, wait until 1 legal day
 *   before the deadline) ──▶ done
 *        │ timeout
 *        ▼
 *   NoEvidence (recorded; the receipt says so)
 *
 * then Compile (erased vs kept) → Close (signed receipt).
 */
export function erasureDefinition(
  tasksFunctionArn: string,
): Record<string, unknown> {
  const invoke = (payload: Record<string, unknown>) => ({
    Type: "Task",
    Resource: "arn:aws:states:::lambda:invoke",
    Parameters: { FunctionName: tasksFunctionArn, Payload: payload },
    Retry: [
      {
        ErrorEquals: [
          "Lambda.ServiceException",
          "Lambda.AWSLambdaException",
          "Lambda.SdkClientException",
          "Lambda.TooManyRequestsException",
        ],
        IntervalSeconds: 2,
        MaxAttempts: 4,
        BackoffRate: 2,
        JitterStrategy: "FULL",
      },
    ],
  });

  const waitFor = (reminder: boolean, timeoutPath: string) => ({
    Type: "Task",
    Resource: "arn:aws:states:::lambda:invoke.waitForTaskToken",
    Parameters: {
      FunctionName: tasksFunctionArn,
      Payload: {
        action: "deliver",
        "taskToken.$": "$$.Task.Token",
        "tenantId.$": "$.tenantId",
        "requestId.$": "$.requestId",
        "handlerId.$": "$.handler.handlerId",
        reminder,
      },
    },
    TimeoutSecondsPath: timeoutPath,
    Retry: [
      {
        // A handler that's briefly down: try the delivery again, with backoff.
        ErrorEquals: [
          "WebhookDeliveryError",
          "Lambda.ServiceException",
          "Lambda.TooManyRequestsException",
        ],
        IntervalSeconds: 10,
        MaxAttempts: 3,
        BackoffRate: 3,
        JitterStrategy: "FULL",
      },
    ],
  });

  const ids = { "tenantId.$": "$.tenantId", "requestId.$": "$.requestId" };

  return {
    Comment:
      "Consent: erasure request (DPDP s.12), orchestrated through the customer's handlers",
    StartAt: "Resolve",
    States: {
      Resolve: {
        ...invoke({ action: "resolve", ...ids }),
        ResultSelector: { "handlers.$": "$.Payload.handlers" },
        ResultPath: "$.resolved",
        Next: "FanOut",
      },
      FanOut: {
        Type: "Map",
        ItemsPath: "$.resolved.handlers",
        ItemSelector: { ...ids, "handler.$": "$$.Map.Item.Value" },
        MaxConcurrency: 10,
        ItemProcessor: {
          ProcessorConfig: { Mode: "INLINE" },
          StartAt: "Deliver",
          States: {
            Deliver: {
              ...waitFor(false, "$.handler.reminderSeconds"),
              Catch: [
                {
                  ErrorEquals: ["States.ALL"],
                  ResultPath: "$.firstError",
                  Next: "Escalate",
                },
              ],
              End: true,
            },
            Escalate: {
              ...invoke({
                action: "escalate",
                ...ids,
                "handlerId.$": "$.handler.handlerId",
              }),
              ResultPath: null,
              Next: "Remind",
            },
            Remind: {
              ...waitFor(true, "$.handler.finalSeconds"),
              Catch: [
                {
                  ErrorEquals: ["States.ALL"],
                  ResultPath: "$.finalError",
                  Next: "NoEvidence",
                },
              ],
              End: true,
            },
            NoEvidence: {
              ...invoke({
                action: "noEvidence",
                ...ids,
                "handlerId.$": "$.handler.handlerId",
              }),
              OutputPath: "$.Payload",
              End: true,
            },
          },
        },
        ResultPath: "$.results",
        Next: "Compile",
      },
      Compile: {
        ...invoke({ action: "compile", ...ids, "results.$": "$.results" }),
        ResultPath: null,
        Next: "Close",
      },
      Close: {
        ...invoke({ action: "close", ...ids }),
        OutputPath: "$.Payload",
        End: true,
      },
    },
  };
}
