import type { Metadata } from "next";
import { OpsSignIn } from "../../../components/console/OpsSignIn";

export const metadata: Metadata = {
  title: "Operator sign-in",
  robots: { index: false, follow: false },
};

export default function SignInPage() {
  return (
    <main
      className="page-wrap"
      style={{ maxInlineSize: "34rem", paddingBlock: "var(--s-16)" }}
    >
      <p
        style={{ margin: 0, fontFamily: "var(--serif)", fontSize: "1.375rem" }}
        translate="no"
      >
        Consent
      </p>
      <h1
        style={{
          margin: "var(--s-2) 0 var(--s-6)",
          fontSize: "var(--t-h1)",
          fontWeight: 400,
          fontFamily: "var(--serif)",
        }}
      >
        Operator sign-in
      </h1>
      <OpsSignIn />
    </main>
  );
}
