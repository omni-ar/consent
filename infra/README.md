# infra

AWS CDK v2 (TypeScript). Two stacks arrive in Weeks 2–3:

- **data plane**: deployed into the customer's account, synthesised to a publishable CloudFormation template.
- **control plane**: our account; metadata only, never personal data.

Region `ap-south-1`. Free-tier rules live in `docs/aws-guardrails.md`.
