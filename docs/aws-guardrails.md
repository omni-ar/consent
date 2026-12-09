# AWS guardrails: stay at $0, stay secure

Do this **once, before anything is deployed to AWS.** Every step is done by a human in the AWS console or Git Bash. Claude never runs these and never sees credentials.

Region for everything: **Asia Pacific (Mumbai) `ap-south-1`**.

## Status (9 Dec 2026)

Setup is **complete**. Evidence comes from read-only CLI calls as `consent-admin` (`--profile consent-dev`), or from Arjit's console confirmation where no free read-only API exists. Nothing was created or changed to check it.

| Item                   | State                                                                                                                                                                                               | Evidence                                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Account plan           | **Free, ACTIVE**; USD 120 credits; **ends 6 Jun 2027**                                                                                                                                              | `aws freetier get-account-plan-state`                                                         |
| CLI sign-in            | `aws login`, profile `consent-dev`, region `ap-south-1`, CLI 2.43.5                                                                                                                                 | `aws sts get-caller-identity` → `user/consent-admin`; `aws configure get region`              |
| Root user              | MFA on, **no access keys**                                                                                                                                                                          | `aws iam get-account-summary` (`AccountMFAEnabled: 1`, `AccountAccessKeysPresent: 0`)         |
| `consent-admin`        | In `Admins` (AdministratorAccess), 1 MFA device, **0 access keys**                                                                                                                                  | `iam list-groups-for-user`, `list-mfa-devices`, `list-access-keys`                            |
| Account alias          | Set                                                                                                                                                                                                 | `iam list-account-aliases` (one alias)                                                        |
| Budgets                | `consent-zero-spend` (alert on actual > $0.01); `consent-1-usd` (actual 50%, actual 100%, forecast 100%)                                                                                            | `budgets describe-budgets`, `describe-notifications-for-budget`                               |
| Free Tier alerts       | On                                                                                                                                                                                                  | Arjit's console confirmation (no read-only API)                                               |
| Cost Anomaly Detection | Configured                                                                                                                                                                                          | Arjit's console confirmation (not re-checked: Cost Explorer API calls are billed per request) |
| Billable resources     | **None** in all 18 enabled regions: EC2, EBS, Elastic IPs, NAT gateways, load balancers, RDS, Lambda, DynamoDB, Secrets Manager, CloudFormation stacks, customer-managed KMS keys; **0** S3 buckets | read-only `describe`/`list` sweep, no permission errors                                       |

**Open (optional):** the Asia Pacific (Hyderabad) `ap-south-2` opt-in region is enabled. It costs nothing, but nothing here uses it; disabling it (Account → AWS Regions → Hyderabad → Disable) removes one more place resources could be launched by mistake.

**Not yet confirmed:** a calendar reminder for the plan end date (Part A, step 3).

## Why the plan looks like this

AWS accounts created on the new sign-up flow start on the **Free plan**:

- **No charges are possible** while on the Free plan. Usage beyond the always-free limits draws down sign-up credits (USD 100, plus up to 100 more earned through console activities).
- The plan **ends 6 months after sign-up** (or when credits run out). Then the account must be upgraded to the Paid plan, or it's suspended and erased after 90 days.
- **AWS Organizations and IAM Identity Center are not available on the Free plan.** Joining an organization, or activating "advanced features", **upgrades the account to Paid automatically and can't be undone.**

So this project:

1. **Stays on the Free plan** for v1. The plan itself is the hardest spending cap there is.
2. **Doesn't use AWS Organizations or Service Control Policies.** Cost traps are blocked by the Free plan, by budget alarms, and by code review (the banned list in Part G).
3. Uses **two separate Free-plan accounts** when the demo customer arrives (Week 2): "control plane" (ours) and "demo customer" (data plane). They talk only over HTTPS, which is exactly how a real customer's account would talk to us, because real customers aren't in our organization.
4. Signs the CLI in with **`aws login`** (short-lived credentials from your console sign-in), so **no access keys exist anywhere.**

Sources: [Free Tier plans](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html), [services on the Free plan](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html), [`aws login`](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html).

---

## Part A. Check your account's plan (2 minutes)

1. Sign in at https://console.aws.amazon.com with your **root** email (the email you signed up with).
2. In the top search bar type **Billing** and open **Billing and Cost Management**.
3. On its home page, look for the **Free plan** / **Credits remaining** panel.
   - Note the **credits remaining** and the **plan end date** (for this account: 6 Jun 2027). Put a calendar reminder **2 weeks before** it (23 May 2027): "Consent AWS: tear down before the Free plan ends". This project stays on the Free plan; upgrading is never done as part of setup or a deploy, and only ever with Arjit's explicit decision.
4. Top-right region menu: choose **Asia Pacific (Mumbai) ap-south-1**.

## Part B. Lock the root user (5 minutes)

1. Top-right account name → **Security credentials**.
2. Under **Multi-factor authentication (MFA)** → **Assign MFA device**.
3. Name it `root-passkey` (or `root-phone`), choose **Passkey or security key** (Windows Hello works) or **Authenticator app**, and follow the prompts.
4. On the same page, under **Access keys**, make sure there are **none**. If any exist: **Actions → Delete**.
5. Done when the page shows one MFA device and zero access keys for root.

From now on, the root user is only for billing and account settings.

## Part C. Create your everyday admin user (10 minutes)

1. Search bar → **IAM**.
2. Left menu **User groups** → **Create group**. Name: `Admins`. Attach the policy **AdministratorAccess**. **Create group**.
3. Left menu **Users** → **Create user**.
   - User name: `consent-admin`
   - Tick **Provide user access to the AWS Management Console**.
   - If asked, choose **I want to create an IAM user**.
   - **Custom password**: a strong one from your password manager. Untick "must create a new password at next sign-in".
   - **Next** → **Add user to group** → tick `Admins` → **Next** → **Create user**.
4. On the success page, copy the **Console sign-in URL** into your password manager.
5. IAM **Dashboard** → **AWS Account** panel → **Account Alias** → **Create** → a short, unique alias (for example `consent-dev-ap`). The sign-in URL becomes `https://<alias>.signin.aws.amazon.com/console`.
6. **Sign out of root.** Sign in at that URL as `consent-admin`.
7. Top-right `consent-admin` → **Security credentials** → **Assign MFA device** (same as Part B).
8. Done when you're signed in as `consent-admin` with MFA, and the top-right shows `consent-admin @ <alias>`.

## Part D. Budget alarms (5 minutes)

These email you the moment real usage starts (credits are also money).

1. Search bar → **Budgets** → **Create budget**.
2. **Use a template (simplified)** → **Zero spend budget**.
   - Budget name: `consent-zero-spend`
   - Email recipients: your email.
   - **Create budget**.
3. **Create budget** again → **Customize (advanced)** → **Cost budget** → **Next**.
   - Name: `consent-1-usd`, Period **Monthly**, **Recurring**, **Fixed**, amount **1.00**.
   - **Next** → **Add an alert threshold** three times:
     - 50% of budgeted amount, **Actual**, your email
     - 100%, **Actual**, your email
     - 100%, **Forecasted**, your email
   - **Next** → **Next** → **Create budget**.
4. Done when **Budgets** lists both budgets. (The first two budgets in an account are free.)

## Part E. Free Tier and anomaly alerts (3 minutes)

1. **Billing and Cost Management** → left menu **Billing preferences** → **Alert preferences** → **Edit**.
2. Tick **Receive AWS Free Tier alerts**, enter your email, **Update**.
3. Left menu **Cost Anomaly Detection** (if it's shown for your account):
   - **Create monitor** → **AWS services** → name `consent-services` → **Next**.
   - **Create a new subscription**: name `consent-anomalies`, frequency **Individual alerts**, threshold **$1 absolute**, your email → **Create monitor**.
   - If AWS already created a default services monitor, just add the subscription to it.
   - If the page isn't available on your plan, skip it: Part D covers you.

## Part F. Install the AWS CLI and sign in without keys (10 minutes)

1. Download the Windows installer: https://awscli.amazonaws.com/AWSCLIV2.msi and run it (Next → Next → Install).
2. **Close and reopen** the VS Code terminal (Git Bash), then check the version is **2.32.0 or newer**:
   ```bash
   aws --version
   ```
3. Set the region for this project's profile:
   ```bash
   aws configure set region ap-south-1 --profile consent-dev
   ```
4. Sign in through the browser (no access keys):
   ```bash
   aws login --profile consent-dev
   ```
   A browser tab opens. Sign in as **`consent-admin`** (not root) and approve.
5. Check it worked:
   ```bash
   aws sts get-caller-identity --profile consent-dev
   ```
   You should see JSON whose `Arn` ends in `:user/consent-admin`. The 12-digit `Account` number is fine to keep private; don't paste it publicly.
6. Credentials refresh by themselves for up to 12 hours. After that, run step 4 again.

## Part G. Never do these (they cost money or upgrade the account)

- Create or join **AWS Organizations**, enable **IAM Identity Center** or **Control Tower**, or click **Activate advanced features** / **Upgrade plan** (one-way).
- Create **access keys** for root or for `consent-admin`. (CI uses GitHub OIDC in Week 3, also keyless.)
- Launch anything from the banned list: NAT gateways, EC2, RDS/Aurora, load balancers, Elastic IPs, KMS customer-managed keys, Secrets Manager, CloudWatch Synthetics, Express Step Functions, Object Lock **COMPLIANCE** mode.
- Paste credentials, the account number or MFA codes into chat, code, issues or screenshots.

## Part H. The demo customer account (Week 2, not now)

When Week 2 starts, Claude will give the steps to create a second Free-plan account for the fictional customer (a plus-address of your email works, such as `you+consent-customer@gmail.com`), then repeat Parts B–F there with the profile `consent-customer`.

---

## Checklist

✓ = verified by a read-only CLI call (see Status). ☑ = confirmed by Arjit in the console, no read-only API to check it.

- [x] A: Free plan confirmed ✓, region set to Mumbai ✓
- [ ] A: plan end date (6 Jun 2027) in your calendar
- [x] B: root MFA on, root has no access keys ✓
- [x] C: `consent-admin` user with MFA, account alias created ✓
- [x] D: `consent-zero-spend` and `consent-1-usd` budgets exist, with alerts ✓
- [x] E: Free Tier alerts on ☑, Cost Anomaly Detection ☑
- [x] F: `aws sts get-caller-identity --profile consent-dev` shows `consent-admin` ✓
