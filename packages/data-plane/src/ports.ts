import type {
  EvidenceSubmission,
  Heartbeat,
  HandlerConfig,
  HandlerResult,
  Notice,
  RightsRequest,
  StageEvent,
} from "@consent/contracts";
import type { Ledger, Signer } from "@consent/ledger";

/**
 * Everything the data plane talks to, as interfaces. AWS adapters live in
 * aws.ts, in-memory ones in memory.ts; the logic never imports an SDK, so it
 * runs the same in tests, on LocalStack and in a customer's account.
 */

export interface Mailer {
  send(to: string, subject: string, text: string): Promise<void>;
}

export interface Workflow {
  /** Starts the erasure state machine for a request. Idempotent on requestId. */
  startErasure(input: { tenantId: string; requestId: string }): Promise<void>;
  succeed(taskToken: string, output: unknown): Promise<void>;
}

export interface OtpRecord {
  codeHash: string;
  expiresAt: number;
  attempts: number;
}

export interface OtpStore {
  /** The pending code for an email hash, if any. */
  get(emailHash: string): Promise<OtpRecord | null>;
  put(emailHash: string, record: OtpRecord): Promise<void>;
  delete(emailHash: string): Promise<void>;
  /** Counts a send in the current window and returns the new count (rate limit). */
  countSend(emailHash: string, windowStart: number): Promise<number>;
}

export interface RequestStore {
  /** The next human request number for a month, e.g. RQ-2612-0007. */
  nextRequestId(tenantId: string, yymm: string): Promise<string>;
  create(r: RightsRequest): Promise<void>;
  get(tenantId: string, requestId: string): Promise<RightsRequest | null>;
  listFor(tenantId: string, principalId: string): Promise<RightsRequest[]>;
  /** Every request of the tenant, for the operator console. */
  listAll(tenantId: string): Promise<RightsRequest[]>;
  /** Appends a stage once (no-op if the request already has it). */
  addStage(
    tenantId: string,
    requestId: string,
    stage: StageEvent,
  ): Promise<RightsRequest>;
  setOutcome(
    tenantId: string,
    requestId: string,
    outcome: NonNullable<RightsRequest["outcome"]>,
  ): Promise<void>;

  /** The open task token for a handler's delivery (one per handler per request). */
  putTaskToken(
    tenantId: string,
    requestId: string,
    handlerId: string,
    token: string,
  ): Promise<void>;
  takeTaskToken(
    tenantId: string,
    requestId: string,
    handlerId: string,
  ): Promise<string | null>;

  putEvidence(
    tenantId: string,
    e: EvidenceSubmission,
    receivedAt: string,
  ): Promise<void>;
  listEvidence(
    tenantId: string,
    requestId: string,
  ): Promise<EvidenceSubmission[]>;

  putReceipt(
    tenantId: string,
    requestId: string,
    receipt: unknown,
  ): Promise<void>;
  getReceipt(tenantId: string, requestId: string): Promise<unknown | null>;
}

export interface HealthStore {
  put(h: Heartbeat): Promise<void>;
  /** Newest first. */
  recent(tenantId: string, limit: number): Promise<Heartbeat[]>;
}

export interface HandlerRegistry {
  list(tenantId: string): Promise<HandlerConfig[]>;
  /** Current and (during rotation) previous secret. */
  secrets(tenantId: string, handlerId: string): Promise<string[]>;
}

/** Secrets generated at deploy time and kept in SSM SecureString. */
export interface DataPlaneSecrets {
  /** HMAC key for citizen session tokens. */
  sessionKey: string;
  /** HMAC pepper for pseudonymous principal ids and OTP hashing. */
  emailPepper: string;
  /** Shared secrets the customer's backend signs consent ingests with. */
  ingestSecrets: string[];
  /** Signs heartbeats to the control plane (shared with our control plane). */
  heartbeatSecret?: string | undefined;
}

export interface Deps {
  tenantId: string;
  notice: Notice;
  ledger: Ledger;
  signer: Signer;
  requests: RequestStore;
  otp: OtpStore;
  mailer: Mailer;
  workflow: Workflow;
  handlers: HandlerRegistry;
  secrets: DataPlaneSecrets;
  health: HealthStore;
  /** The customer's operators (DPO, support), allowed into the console. */
  operatorEmails: string[];
  /** Data-plane template version, reported in heartbeats. */
  version: string;
  /** Where heartbeats go (our control plane). Empty: none sent. */
  controlPlaneUrl: string;
  /** Origins allowed to call the citizen API from a browser (CORS). */
  allowedOrigins: string[];
  /** False when the Function URL's CORS config handles it (deployed). */
  corsInFunction?: boolean;
  /** Public base URL of this API, for handler callbacks. */
  publicUrl: string;
  legalDaySeconds: number;
  now: () => Date;
}

export type { HandlerResult };
