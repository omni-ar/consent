# Local development

Everything runs on your machine through Docker. Nothing in this setup touches real AWS or uses free-tier quota.

| Service        | Purpose                                                        | URL                                  | Needs sign-up?  |
| -------------- | -------------------------------------------------------------- | ------------------------------------ | --------------- |
| Mailpit        | Catches every email (OTP codes, escalations, fix-it emails)    | http://localhost:8025 (SMTP `:1025`) | No              |
| DynamoDB Local | Plain DynamoDB for ledger tests (conditional writes)           | http://localhost:8100                | No              |
| LocalStack     | Lambda, Step Functions, Scheduler, S3, SSM and SES, for wiring | http://localhost:4566                | Free auth token |

LocalStack is only for checking that the pieces connect. **Don't use it to prove legal-clock timing** (D18).

## Commands

All commands are for **Git Bash** (VS Code terminal), run from the repo root.

```bash
pnpm dev:infra          # start (LocalStack is included only if LOCALSTACK_AUTH_TOKEN is set in .env)
pnpm dev:infra:status   # show running containers
pnpm dev:infra:down     # stop and remove containers (LocalStack state in .localstack/ is kept)
```

## One-time setup

### 1. Start Docker Desktop

1. Open **Docker Desktop** from the Start menu.
2. Wait until the bottom-left corner shows **Engine running** (green).
3. Check in a VS Code terminal:
   ```bash
   docker info --format '{{.ServerVersion}}'
   ```
   It works if it prints a version number, such as `28.3.3`. If it prints `error during connect`, the engine isn't running yet.

### 2. Get a free LocalStack auth token

LocalStack moved to a single image that needs an auth token. The **free non-commercial plan** has the same features as the old community image.

1. Go to https://app.localstack.cloud and choose **Sign up**. Use GitHub or email.
2. When asked for a plan, choose the **free / non-commercial (Hobby)** option. Don't enter card details: the free plan doesn't need them.
3. Open **Settings → Auth Tokens** (https://app.localstack.cloud/settings/auth-tokens).
4. Under **Emulator Access**, check that an **AWS** licence badge is shown. If you see **Self Assign Licenses** instead, pick the free subscription and click **Assign license**.
5. Copy your **Developer Token**. Treat it like a password.

### 3. Put the token in `.env`

1. In the repo root, copy the example file:
   ```bash
   cp .env.example .env
   ```
2. Open `.env` and set the token:
   ```
   LOCALSTACK_AUTH_TOKEN=ls-xxxxxxxxxxxxxxxx
   ```
3. Check that git ignores it. This command should print `.gitignore:...:.env*  .env`:
   ```bash
   git check-ignore -v .env
   ```

### 4. Start everything

```bash
pnpm dev:infra
```

The first run downloads about 1.5 GB of images and takes a few minutes. It worked if you see:

```
Local infra is up:
  Mailpit UI      http://localhost:8025   (SMTP localhost:1025)
  DynamoDB Local  http://localhost:8100
  LocalStack      http://localhost:4566   (licence active)
```

### 5. Verify each service

1. **Mailpit:** open http://localhost:8025. You should see an empty inbox.
2. **DynamoDB Local:**
   ```bash
   curl -s -X POST http://localhost:8100 -H 'X-Amz-Target: DynamoDB_20120810.ListTables' -H 'Content-Type: application/x-amz-json-1.0' -H 'Authorization: AWS4-HMAC-SHA256 Credential=local/20260101/ap-south-1/dynamodb/aws4_request, SignedHeaders=host, Signature=x' -d '{}'
   ```
   You should see `{"TableNames":[]}`, which means no tables yet.
3. **Test email through Mailpit:**
   ```bash
   printf 'Subject: OTP test


   ```

Your code is 123456

' | curl -s smtp://localhost:1025 --mail-from noreply@example.test --mail-rcpt patient@example.test -T -

````
Refresh http://localhost:8025. The "OTP test" email should be in the inbox.
4. **LocalStack** (only after steps 2–3):
```bash
curl -s http://localhost:4566/_localstack/info | grep -oE '"(edition|is_license_activated)": *"?[a-z]+"?'
````

You should see `"edition": "pro"` and `"is_license_activated": true`.

## Run the whole product locally (data plane on LocalStack)

Everything below runs on your machine. Nothing touches your AWS account: every
CDK command for LocalStack uses placeholder credentials (`test`/`test`) and no
AWS profile, and the scenario runner refuses any data plane that isn't
LocalStack.

1. Start the local infra (needs the LocalStack token from step 2):
   ```bash
   pnpm dev:infra
   ```
2. Deploy the data plane to LocalStack (first time about 3 minutes):
   ```bash
   cd infra
   export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=ap-south-1 CDK_DISABLE_CLI_TELEMETRY=true
   unset AWS_PROFILE
   npx cdklocal bootstrap aws://000000000000/ap-south-1
   pnpm local:deploy
   cd ..
   ```
   The last lines print `ApiUrl`, `PublicKey` and the other outputs. They are
   also saved to `infra/cdk.out/local-outputs.json` (gitignored).
3. Start the demo clinic (the fictional customer's site and webhook handlers):
   ```bash
   pnpm --filter @consent/demo-clinic dev
   ```
   Open http://localhost:3002 and create an account with some boxes ticked.
4. In a second terminal, start the Privacy Centre in live mode:
   ```bash
   pnpm --filter @consent/privacy-centre dev:live
   ```
   Open http://localhost:3001, choose **Sign in to choose**, use the same email,
   and read the code at http://localhost:8025 (Mailpit).
5. In a third terminal, start the operator console and public site in live mode:
   ```bash
   pnpm --filter @consent/console dev:live
   ```
   Open http://localhost:3000 for the public site, and
   http://localhost:3000/console/sign-in as the operator
   `dpo@nimbus-care.example` (code in Mailpit). The case board shows every
   request; Enter opens a case; "Download audit file" exports it.
   The vital-signs monitor fills in as the hourly self-test runs. To run one
   now:
   ```bash
   export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=ap-south-1
   unset AWS_PROFILE
   F=$(aws --endpoint-url http://localhost:4566 lambda list-functions --query "Functions[?contains(FunctionName,'SelfTest')].FunctionName" --output text)
   aws --endpoint-url http://localhost:4566 lambda invoke --function-name "$F" /dev/null
   ```
6. Run the scripted stories end to end:
   ```bash
   pnpm sim erasure-partial
   pnpm sim tamper-detect
   ```

**After a LocalStack restart** its state is gone: repeat step 2. Each deploy
gets a new API URL; the clinic picks it up by itself, the Privacy Centre and
the console need their `dev:live` restarted.

**End-to-end tests** (no LocalStack needed: production builds on sample data):

```bash
pnpm e2e
```

**Demo switches for the clinic's handlers** (escalation path): start it with
`SLOW_HANDLER=ehr SLOW_HANDLER_SECONDS=120` or `FAILING_HANDLER=ehr`.

**Without a data plane**, `pnpm --filter @consent/privacy-centre dev` runs the
prototype on sample data (no sign-in).

## Troubleshooting

- **"Docker is not running"**: do step 1.
- **Port already in use (8100, 8025, 4566)**: find the process with `netstat -ano | grep :8100`, then stop it or change the left-hand port in `docker-compose.yml`.
- **LocalStack exits right after starting**: the token is missing or invalid, or no licence is assigned. Check steps 2.4 and 3, then run `docker compose --profile aws logs localstack`.
- **Licence NOT active**: assign the AWS licence on the Auth Tokens page (step 2.4).
- **The data plane answers 403 to the browser**: LocalStack's gateway only lets known browser origins through. `docker-compose.yml` allows `http://localhost:3001` and `:3002` (`EXTRA_CORS_ALLOWED_ORIGINS`); recreate the container after changing it (`pnpm dev:infra`).
- **Sign-in codes never arrive**: LocalStack's Lambda containers reach Mailpit through `host.docker.internal`, mapped by `LAMBDA_DOCKER_FLAGS` in `docker-compose.yml`.
- **Functions time out on first call**: the first cold start pulls a runtime image; try again after a minute.
