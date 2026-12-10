import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Masthead, SiteFooter } from "../../../components/Chrome";
import { SignIn } from "../../../components/SignIn";
import { copy } from "../../../lib/i18n";
import { LIVE } from "../../../lib/live";

export const metadata: Metadata = {
  title: copy.en.signInTitle,
  robots: { index: false },
};

/** Sign in by emailed code. Exists only when a data plane is configured. */
export default function Page() {
  if (!LIVE) notFound();
  return (
    <>
      <Masthead locale="en" path="/sign-in" />
      <main className="page-wrap">
        <SignIn locale="en" />
      </main>
      <SiteFooter locale="en" />
    </>
  );
}
