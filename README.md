# Consent

Consent helps an Indian health app follow the DPDP Act, India's privacy law, without handing its patients' data to anyone else.

It does three things:

1. **Asks properly.** Patients see, in English or Hindi, exactly what their data is used for, and switch each use on or off. Turning something off takes the same single step as turning it on, because the law says it must.
2. **Keeps proof.** Every choice is written into a tamper-evident record and comes with a receipt the patient can check themselves.
3. **Handles requests on time.** When someone asks to see, fix or erase their data, Consent tracks the legal deadline, asks the company's own systems to do the work, and closes with a signed list of what was erased and what had to be kept (and why).

The unusual part: **it runs inside the company's own AWS account.** The patient data never comes to us. We only ever see counts, deadlines and whether the system is healthy.

> This is a project, not a legal product. It is not a registered "Consent Manager" under the DPDP Act, not part of ABDM, and nothing here is legal advice. Anything legal we haven't confirmed is marked `VERIFY` in the code.

---

## See it working (about 15 minutes, all on your laptop)

You need Node 22, pnpm, Docker Desktop and a free LocalStack account. Nothing below touches a real AWS account.

```bash
pnpm install
cp .env.example .env            # then paste your LocalStack token into .env
pnpm dev:infra                  # Mailpit (email), DynamoDB Local, LocalStack
```

Deploy the customer side into LocalStack:

```bash
cd infra
export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=ap-south-1
unset AWS_PROFILE
npx cdklocal bootstrap aws://000000000000/ap-south-1
pnpm local:deploy
cd ..
```

Then start the three apps, each in its own terminal:

```bash
pnpm --filter @consent/demo-clinic dev            # http://localhost:3002  a fictional clinic
pnpm --filter @consent/privacy-centre dev:live    # http://localhost:3001  the patient's side
pnpm --filter @consent/console dev:live           # http://localhost:3000  site + operator console
```

Now walk through it:

1. Open the clinic, sign up with any `@example.test` email, tick a couple of boxes.
2. Open the Privacy Centre, sign in with the same email. The code arrives in Mailpit at http://localhost:8025.
3. Switch something off. A receipt prints, signed. Press **Verify the chain**.
4. Press **Ask us to erase your data**. Watch the request close: three kinds of data erased, consultation notes kept under medical-record rules, with a date.
5. Sign in to the console as `dpo@nimbus-care.example`. The case is on the board; press Enter to open it, then download the audit file.

Or let the scripts do it:

```bash
pnpm sim erasure-partial   # the whole story above, end to end
pnpm sim tamper-detect     # edit one record in the database; watch verification break at that entry
```

Full instructions and troubleshooting: [`docs/local-dev.md`](docs/local-dev.md).

**Just want to look?** `pnpm --filter @consent/privacy-centre dev` runs the Privacy Centre on sample data, no Docker needed.

---

## How it fits together

```
 Patient's browser ──────────────┐
                                 ▼
   ┌──────────── the company's AWS account ────────────────┐
   │  Consent data plane: one API, a DynamoDB table,       │
   │  a Step Functions workflow, signing key in SSM        │──── counts, deadlines, health ───▶  our control plane
   │        │ signed webhooks          ▲ signed evidence   │      (never personal data)
   │        ▼                          │                    │
   │  the company's own systems (they do the actual delete) │
   └────────────────────────────────────────────────────────┘
```

- The browser talks straight to the company's data plane, so patient data never passes through our servers.
- Consent never runs a `DELETE` in anyone's database. It sends a signed request to the company's own code, which does the work and reports back.
- Each patient has their own hash chain of consent changes, signed with Ed25519. A signed checkpoint over all chains is written hourly to locked storage, so history can't be quietly rewritten.
- An hourly self-test checks the data plane can still do its job. The operator console draws it as a heartbeat: steady, irregular, or flat.

## What's in the repo

| Folder                              | What it is                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------- |
| `apps/privacy-centre`               | The patient's side: choices, receipts, request tracker. English and Hindi.  |
| `apps/console`                      | Our public site, and the operator console (case board, evidence, health).   |
| `apps/demo-clinic`                  | "Nimbus Care", a made-up clinic that uses Consent. Deliberately ordinary.   |
| `packages/data-plane`               | The API and workflow that run in the customer's account.                    |
| `packages/ledger`                   | The tamper-evident record: hash chains, signing, checkpoints.               |
| `packages/legal-clock`              | Deadline maths, in India time, tested on its own.                           |
| `packages/contracts`                | The shapes of everything (zod), shared by all parts.                        |
| `packages/webhooks`, `packages/sdk` | Signed webhooks, and the library a customer's backend uses.                 |
| `packages/design`                   | The look (colours, type) and the security headers, shared by both web apps. |
| `infra`                             | The AWS CDK stack, with tests that refuse anything that would cost money.   |
| `sim`, `e2e`                        | Scripted stories, and browser tests.                                        |

Design rules are in [`DESIGN.md`](DESIGN.md). Big decisions are in [`docs/adr`](docs/adr).

## How we know it works

Numbers below come from actual runs, not estimates.

- **171 automated tests**: 157 unit and integration tests (some against DynamoDB Local), and 14 browser tests on production builds, including accessibility scans with axe.
- **The full erasure story runs end to end** on LocalStack: sign-up, sign-in by emailed code, a withdrawal, an erasure through four handlers, and a signed receipt that verifies.
- **Tampering is caught.** Editing one row directly in DynamoDB breaks verification at exactly that entry.
- **25 writers at once on one patient's record** still produce one unbroken chain (in memory; 15 at once against DynamoDB Local).
- **Pages are light:** 81 KB of fonts on English pages, 192 KB on Hindi pages, and no layout shift (measured CLS 0 to 0.002).
- **No page scrolls sideways** at 320, 390, 768, 1024 or 1440 pixels wide, in either language.
- **The AWS stack is checked before it exists:** tests fail if it would create a NAT gateway, a database server, a paid encryption key, a public bucket, or any IAM wildcard.

`pnpm test` runs the first group, `pnpm e2e` the browser tests. CI runs both on every push.

## Choices we made, and their costs

- **Free AWS plan, no AWS Organizations.** Joining Organizations would end the free plan for good. So the demo customer gets its own separate free account, which is also how a real customer works.
- **The signing key lives in SSM, not KMS** (ADR 0001). KMS costs money; SSM is free. The cost: the key is in the function's memory while it signs. Production should switch to KMS, which is a one-file change.
- **Deadlines come from each company's published response periods.** The law caps complaint responses at 90 days (DPDP Rules 2025, Rule 14(3)) and the code enforces that. It sets no fixed period for erasure, so we don't invent one.
- **Days are counted in India time, and the day the request arrived doesn't count.** That's how "within 30 days" is usually read. It's marked `VERIFY` for a lawyer to confirm.
- **Hindi headlines use a sans-serif font.** A Hindi serif font would have pushed pages well past our size budget.
- **LocalStack proves the wiring, not the timing.** Long legal waits need a real AWS run, which is the next step.

## Not done yet

- Deploying to real AWS (needs approval and a second free AWS account), and the time-compressed deadline test there.
- Our control plane as its own AWS stack, and "Launch stack" releases for customers.
- A native Hindi speaker's review of the Hindi text.
- A lawyer's look at everything marked `VERIFY`.

## Licence

No licence yet. All rights reserved until one is chosen.
