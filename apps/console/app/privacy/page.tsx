import type { Metadata } from "next";
import { ResetAnalyticsChoice } from "../../components/site/AnalyticsConsent";
import {
  Breadcrumbs,
  SiteFooter,
  SiteHeader,
} from "../../components/site/Chrome";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "What this website collects (only what you send us, and analytics if you agree), why, how long we keep it, and how to reach us.",
  alternates: { canonical: "/privacy" },
};

/**
 * The privacy policy for this website (§21 item 19). It covers the site only:
 * the product itself runs in each customer's own AWS account, under their
 * notice, and we never receive that data.
 */
export default function Privacy() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="page-wrap">
        <Breadcrumbs
          trail={[
            { name: "Home", href: "/" },
            { name: "Privacy policy", href: "/privacy" },
          ]}
        />
        <article className="prose">
          <h1>Privacy policy</h1>
          <p className="meta">
            Applies to this website · last updated 11 December 2026
          </p>

          <h2>What this covers</h2>
          <p>
            This page is about this website only. The Consent product runs
            inside each customer’s own AWS account. The personal data it handles
            belongs to that customer, under their own notice, and never reaches
            us.
          </p>

          <h2>What we collect</h2>
          <ul>
            <li>
              <strong>What you send through the contact form:</strong> your
              name, email address, organisation (if you give it) and your
              message. We use it only to reply to you.
            </li>
            <li>
              <strong>Visit counts, only if you agree:</strong> if you say yes
              on the home page, Google Analytics records which pages were
              viewed, with your IP address shortened. If you say no, or don’t
              answer, nothing is loaded.
            </li>
            <li>
              <strong>Operator sign-in:</strong> if you operate a Consent data
              plane, signing in happens against your own data plane. This
              website doesn’t store your email.
            </li>
          </ul>
          <p>We don’t sell data, show ads, or use tracking cookies.</p>

          <h2>How long we keep it</h2>
          <p>
            Contact messages: until the conversation ends, then at most 12
            months. Analytics: 14 months, Google Analytics’ shortest setting.
          </p>

          <h2>Your choices and rights</h2>
          <p>
            You can ask us what we hold about you, ask us to correct or erase
            it, or complain, using the <a href="/contact">contact form</a>. We
            answer within 30 days.
          </p>
          <ResetAnalyticsChoice />

          <h2>Who we are</h2>
          <p>
            Consent is an independent project, built in India. This policy is
            written plainly to be clear about what this site does; it isn’t
            legal advice for anyone else’s site.
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
