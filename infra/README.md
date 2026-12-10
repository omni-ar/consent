# infra

AWS CDK v2 (TypeScript). Region `ap-south-1`. Free-plan rules live in `docs/aws-guardrails.md`; the stack's own tests (`pnpm test`) enforce the banned list and the security baseline on the synthesised template.

- **Data plane** (`lib/data-plane-stack.ts`): deployed into the customer's account. One Lambda Function URL API, the erasure state machine (Step Functions Standard, task tokens), an hourly signed checkpoint into an S3 Object Lock bucket (GOVERNANCE, 1 day in dev), one DynamoDB table, and the signing key and secrets generated at deploy time into SSM SecureString (ADR 0001). Only the public key is an output.
- **Control plane**: Week 3.

| Command              | What it does                                                             |
| -------------------- | ------------------------------------------------------------------------ |
| `pnpm test`          | Assertion tests on the template (no bundling, no AWS)                    |
| `pnpm synth`         | Synthesises and bundles into `cdk.out/` (gitignored)                     |
| `pnpm local:deploy`  | Deploys `ConsentDataPlane-local` to LocalStack (see `docs/local-dev.md`) |
| `pnpm local:destroy` | Removes it from LocalStack                                               |

There is no real-AWS stage yet: one is added only when a deploy is approved (journey.md §19).
