import styles from "./Chrome.module.css";

const PRIVACY_CENTRE =
  process.env.NEXT_PUBLIC_PRIVACY_CENTRE_URL ?? "http://localhost:3001";

/** The public site's header: the product, a few honest links, the way in for operators. */
export function SiteHeader() {
  return (
    <header className={styles.header}>
      <div className="page-wrap">
        <a className={styles.brand} href="/" translate="no">
          Consent
        </a>
        <nav aria-label="Main" className={styles.nav}>
          <a href="/#how-it-works">How it works</a>
          <a href="/#dpdp-map">DPDP map</a>
          <a href={PRIVACY_CENTRE}>See a Privacy Centre</a>
          <a href="/contact">Contact</a>
          <a className={styles.signIn} href="/console/sign-in">
            Operator sign-in
          </a>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className="page-wrap">
        <p>
          <span translate="no">Consent</span> is tooling for Data Fiduciaries
          under India’s DPDP Act. It is not a registered Consent Manager, not
          part of ABDM, and not legal advice.
        </p>
        <nav aria-label="Footer" className={styles.footerNav}>
          <a href="/privacy">Privacy policy</a>
          <a href="/contact">Contact</a>
          <a href="/console/sign-in">Operator sign-in</a>
        </nav>
      </div>
    </footer>
  );
}

/** Breadcrumbs for inner pages (§21 item 15), with matching structured data. */
export function Breadcrumbs({
  trail,
}: {
  trail: { name: string; href: string }[];
}) {
  const site = process.env.SITE_URL ?? "http://localhost:3000";
  const ld = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((t, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: t.name,
      item: new URL(t.href, site).toString(),
    })),
  };
  return (
    <nav aria-label="Breadcrumb" className={styles.crumbs}>
      <ol>
        {trail.map((t, i) =>
          i === trail.length - 1 ? (
            <li key={t.href} aria-current="page">
              {t.name}
            </li>
          ) : (
            <li key={t.href}>
              <a href={t.href}>{t.name}</a>
            </li>
          ),
        )}
      </ol>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(ld).replace(/</g, "\\u003c"),
        }}
      />
    </nav>
  );
}
