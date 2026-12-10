import type {
  EvidenceSubmission,
  Heartbeat,
  HandlerConfig,
  RightsRequest,
  StageEvent,
} from "@consent/contracts";
import type {
  HandlerRegistry,
  HealthStore,
  Mailer,
  OtpRecord,
  OtpStore,
  RequestStore,
  Workflow,
} from "./ports";

/** In-memory adapters with the same contracts as the AWS ones (tests, local runs). */

export class MemoryOtpStore implements OtpStore {
  private readonly codes = new Map<string, OtpRecord>();
  private readonly sends = new Map<
    string,
    { windowStart: number; count: number }
  >();
  async get(h: string) {
    return this.codes.get(h) ?? null;
  }
  async put(h: string, r: OtpRecord) {
    this.codes.set(h, { ...r });
  }
  async delete(h: string) {
    this.codes.delete(h);
  }
  async countSend(h: string, windowStart: number) {
    const cur = this.sends.get(h);
    const next =
      cur && cur.windowStart === windowStart
        ? { windowStart, count: cur.count + 1 }
        : { windowStart, count: 1 };
    this.sends.set(h, next);
    return next.count;
  }
}

export class MemoryRequestStore implements RequestStore {
  private readonly requests = new Map<string, RightsRequest>();
  private readonly counters = new Map<string, number>();
  private readonly tokens = new Map<string, string>();
  private readonly evidence = new Map<string, EvidenceSubmission>();
  private readonly receipts = new Map<string, unknown>();

  async nextRequestId(tenantId: string, yymm: string) {
    const k = `${tenantId}:${yymm}`;
    const n = (this.counters.get(k) ?? 0) + 1;
    this.counters.set(k, n);
    return `RQ-${yymm}-${String(n).padStart(4, "0")}`;
  }
  async create(r: RightsRequest) {
    const k = `${r.tenantId}:${r.requestId}`;
    if (this.requests.has(k)) throw new Error(`request ${r.requestId} exists`);
    this.requests.set(k, structuredClone(r));
  }
  async get(t: string, id: string) {
    const r = this.requests.get(`${t}:${id}`);
    return r ? structuredClone(r) : null;
  }
  async listFor(t: string, p: string) {
    return [...this.requests.values()]
      .filter((r) => r.tenantId === t && r.principalId === p)
      .map((r) => structuredClone(r));
  }
  async listAll(t: string) {
    return [...this.requests.values()]
      .filter((r) => r.tenantId === t)
      .map((r) => structuredClone(r));
  }
  async addStage(t: string, id: string, stage: StageEvent) {
    const r = this.requests.get(`${t}:${id}`);
    if (!r) throw new Error(`no request ${id}`);
    if (!r.stages.some((s) => s.stage === stage.stage)) r.stages.push(stage);
    return structuredClone(r);
  }
  async setOutcome(
    t: string,
    id: string,
    outcome: NonNullable<RightsRequest["outcome"]>,
  ) {
    const r = this.requests.get(`${t}:${id}`);
    if (!r) throw new Error(`no request ${id}`);
    r.outcome = structuredClone(outcome);
  }
  async putTaskToken(t: string, id: string, h: string, token: string) {
    this.tokens.set(`${t}:${id}:${h}`, token);
  }
  async takeTaskToken(t: string, id: string, h: string) {
    const k = `${t}:${id}:${h}`;
    const token = this.tokens.get(k) ?? null;
    this.tokens.delete(k);
    return token;
  }
  async putEvidence(t: string, e: EvidenceSubmission) {
    this.evidence.set(`${t}:${e.requestId}:${e.handlerId}`, structuredClone(e));
  }
  async listEvidence(t: string, id: string) {
    return [...this.evidence.entries()]
      .filter(([k]) => k.startsWith(`${t}:${id}:`))
      .map(([, v]) => structuredClone(v));
  }
  async putReceipt(t: string, id: string, receipt: unknown) {
    this.receipts.set(`${t}:${id}`, structuredClone(receipt));
  }
  async getReceipt(t: string, id: string) {
    return this.receipts.get(`${t}:${id}`) ?? null;
  }
}

export class MemoryHealthStore implements HealthStore {
  readonly records: Heartbeat[] = [];
  async put(h: Heartbeat) {
    this.records.push(structuredClone(h));
  }
  async recent(t: string, limit: number) {
    return this.records
      .filter((h) => h.tenantId === t)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, limit);
  }
}

export class MemoryMailer implements Mailer {
  readonly sent: { to: string; subject: string; text: string }[] = [];
  async send(to: string, subject: string, text: string) {
    this.sent.push({ to, subject, text });
  }
}

export class MemoryWorkflow implements Workflow {
  readonly started: { tenantId: string; requestId: string }[] = [];
  readonly succeeded: { taskToken: string; output: unknown }[] = [];
  async startErasure(input: { tenantId: string; requestId: string }) {
    if (!this.started.some((s) => s.requestId === input.requestId))
      this.started.push(input);
  }
  async succeed(taskToken: string, output: unknown) {
    this.succeeded.push({ taskToken, output });
  }
}

export class StaticHandlerRegistry implements HandlerRegistry {
  constructor(
    private readonly handlers: HandlerConfig[],
    private readonly secretMap: Record<string, string[]>,
  ) {}
  async list() {
    return this.handlers;
  }
  async secrets(_tenantId: string, handlerId: string) {
    return this.secretMap[handlerId] ?? [];
  }
}
