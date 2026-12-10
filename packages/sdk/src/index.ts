// Types shared by the browser and the server. The server SDK is at
// "@consent/sdk/server" (it signs requests, so it never ships to a browser).
export type {
  ConsentAction,
  ConsentEvent,
  ErasedItem,
  Notice,
  RetainedItem,
  WebhookEvent,
} from "@consent/contracts";
