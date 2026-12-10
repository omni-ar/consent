import type { Metadata } from "next";
import { AnalyticsConsent } from "../components/site/AnalyticsConsent";
import { Architecture } from "../components/site/Architecture";
import { SiteFooter, SiteHeader } from "../components/site/Chrome";
import styles from "./landing.module.css";

export const metadata: Metadata = {
  title: {
    absolute:
      "Consent: DPDP consent and data-rights tooling for healthtech on AWS",
  },
  description:
    "Consent runs in your own AWS account, never touches your databases, and proves every DPDP consent and deadline with signed, verifiable evidence.",
  alternates: { canonical: "/" },
};

const PRIVACY_CENTRE =
  process.env.NEXT_PUBLIC_PRIVACY_CENTRE_URL ?? "http://localhost:3001";

/** DPDP Act 2023 → what Consent does (journey.md §5). Not legal advice; VERIFY rows are marked. */
const MAP: {
  provision: string;
  requires: string;
  feature: string;
  verify?: boolean;
}[] = [
  {
    provision: "s.5 Notice",
    requires:
      "An itemised notice of the data and why, in English or an Eighth-Schedule language",
    feature: "Versioned notices; a Privacy Centre in English and Hindi",
  },
  {
    provision: "s.6 Consent",
    requires:
      "Free, specific, informed, unambiguous; withdrawing as easy as giving",
    feature:
      "One switch per purpose; withdrawing is the same single step as granting",
  },
  {
    provision: "s.6 Records",
    requires: "The fiduciary must be able to show consent was given",
    feature: "A hash-chained, signed ledger and a receipt for every change",
  },
  {
    provision: "s.11 Access",
    requires: "A summary of the personal data processed",
    feature: "Access requests, with a legal clock",
  },
  {
    provision: "s.12 Correction and erasure",
    requires: "Correct, complete, update and erase",
    feature:
      "Erasure orchestrated through your own handlers; erased and kept items itemised with legal bases",
  },
  {
    provision: "s.13 and Rule 14(3) Grievances",
    requires: "A published response period of no more than 90 days",
    feature: "Grievance requests on a legal clock; the 90-day cap is enforced",
    verify: true,
  },
  {
    provision: "s.14 Nomination",
    requires: "Nominate someone to exercise rights",
    feature: "Planned (v2)",
  },
];

export default function Landing() {
  const site = process.env.SITE_URL ?? "http://localhost:3000";
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Consent",
      url: site,
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "Consent",
      applicationCategory: "BusinessApplication",
      operatingSystem: "AWS",
      description:
        "DPDP consent and data-rights tooling that runs in the customer's own AWS account.",
      url: site,
    },
  ];
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="page-wrap">
        <section className={styles.hero}>
          <h1 className={styles.title}>
            <span className={styles.kicker}>
              DPDP consent and data-rights tooling for healthtech teams on AWS
            </span>
            <span className={styles.statement}>
              Your patients’ data never leaves your AWS account. Every consent
              and deadline is provable.
            </span>
          </h1>
          <p className={styles.lede}>
            India’s Digital Personal Data Protection Act asks you to take clear
            consent, make withdrawing as easy as giving, and answer people’s
            requests on time. Consent does that work inside your own cloud,
            without ever touching your databases, and keeps signed evidence that
            you did.
          </p>
          <p className={styles.actions}>
            <a className={styles.primary} href={PRIVACY_CENTRE}>
              See a working Privacy Centre
            </a>
            <a className={styles.secondary} href="/contact">
              Talk to us
            </a>
          </p>
        </section>

        <section
          id="how-it-works"
          className={styles.section}
          aria-labelledby="how-title"
        >
          <h2 id="how-title" className={styles.h2}>
            How it works
          </h2>
          <Architecture />
          <ol className={styles.steps}>
            <li>
              <strong>It runs in your account.</strong> You launch one
              CloudFormation stack. All personal data stays there; our side only
              ever hears counts, deadlines and health.
            </li>
            <li>
              <strong>It never runs a DELETE in your systems.</strong> Requests
              reach your own handlers as signed webhooks; they do the work and
              send back evidence.
            </li>
            <li>
              <strong>It proves what happened.</strong> Every consent change is
              a signed entry in a hash chain, and every request closes with a
              signed receipt: what was erased, what was kept, why, and until
              when.
            </li>
          </ol>
        </section>

        <section
          id="dpdp-map"
          className={styles.section}
          aria-labelledby="map-title"
        >
          <h2 id="map-title" className={styles.h2}>
            What the DPDP Act asks, and what Consent does
          </h2>
          <div
            className={styles.tableWrap}
            role="region"
            aria-label="DPDP map"
            tabIndex={0}
          >
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Provision</th>
                  <th scope="col">What it asks</th>
                  <th scope="col">What Consent does</th>
                </tr>
              </thead>
              <tbody>
                {MAP.map((r) => (
                  <tr key={r.provision}>
                    <th scope="row">{r.provision}</th>
                    <td>{r.requires}</td>
                    <td>
                      {r.feature}
                      {r.verify ? (
                        <span className={styles.verify}>
                          {" "}
                          Check the current Rules text.
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={styles.note}>
            A summary to help you plan, not legal advice. Have your counsel
            confirm how the Act and the DPDP Rules, 2025 apply to you.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="isnt-title">
          <h2 id="isnt-title" className={styles.h2}>
            What Consent is not
          </h2>
          <ul className={styles.isnt}>
            <li>
              Not a <em>Consent Manager</em>: under the DPDP Act that is an
              entity registered with the Data Protection Board. Consent is
              tooling for Data Fiduciaries.
            </li>
            <li>Not part of ABDM, India’s health-data consent framework.</li>
            <li>
              Not a data scanner: it doesn’t search your systems for personal
              data.
            </li>
          </ul>
        </section>
      </main>
      <SiteFooter />
      <AnalyticsConsent />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(ld).replace(/</g, "\\u003c"),
        }}
      />
    </>
  );
}
