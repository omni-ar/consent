# AWS guardrails: stay at $0, stay secure

Do this **once, before anything is deployed to AWS.** Every step is done by a human in the AWS console or Git Bash. Claude never runs these and never sees credentials.

Region for everything: **Asia Pacific (Mumbai) `ap-south-1`**.

## Why the plan looks like this

AWS accounts created on the new sign-up flow start on the **Free plan**:

- **No charges are possible** while on the Free plan. Usage beyond the always-free limits draws down sign-up credits (USD 100, plus up to 100 more earned through console activities).
- The plan **ends 6 months after sign-up** (or when credits run out). Then the account must be upgraded to the Paid plan, or it's suspended and erased after 90 days.
- **AWS Organizations and IAM Identity Center are not available on the Free plan.** Joining an organization, or activating "advanced features", **upgrades the account to Paid automatically and can't be undone.**

So this project:

1. **Stays on the Free plan** for v1. The plan itself is the hardest spending cap there is.
2. **Doesn't use AWS Organizations or Service Control Policies.** Cost traps are blocked by the Free plan, by budget alarms, and by code review (the banned list in the README).
3. Uses **two separate Free-plan accounts** when the demo customer arrives (Week 2): "control plane" (ours) and "demo customer" (data plane). They talk only over HTTPS, which is exactly how a real customer's account would talk to us, because real customers aren't in our organization.
4. Signs the CLI in with **`aws login`** (short-lived credentials from your console sign-in), so **no access keys exist anywhere.**

Sources: [Free Tier plans](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html), [services on the Free plan](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html), [`aws login`](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html).

---

## Part A. Check your account's plan (2 minutes)

1. Sign in at https://console.aws.amazon.com with your **root** email (the email you signed up with).
2. In the top search bar type **Billing** and open **Billing and Cost Management**.
3. On its home page, look for the **Free plan** / **Credits remaining** panel.
   - **You see it:** you're on the Free plan. Note the **credits remaining** and the **plan end date** (6 months after sign-up). Put a calendar reminder **2 weeks before** that date: "Decide: upgrade AWS account or tear down".
   - **You don't see it** (older account, or already Paid): stop here and tell Claude. The cost plan needs an extra step (an Organizations service control policy) for Paid accounts.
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

- [ ] A: Free plan confirmed, end date in calendar, region set to Mumbai
- [ ] B: root MFA on, root has no access keys
- [ ] C: `consent-admin` user with MFA, account alias created
- [ ] D: `consent-zero-spend` and `consent-1-usd` budgets exist
- [ ] E: Free Tier alerts on (anomaly alerts if available)
- [ ] F: `aws sts get-caller-identity --profile consent-dev` shows `consent-admin`
