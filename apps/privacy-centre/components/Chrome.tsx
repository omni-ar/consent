import { CUSTOMER, notice } from "../lib/fixtures/notice";
import { copy, type Locale } from "../lib/i18n";
import { localePath, withBrand } from "../lib/site";
import styles from "./Chrome.module.css";

/**
 * The customer's masthead: their name, whose page this is, and the language
 * switch (DESIGN.md §7.10). Labels are always in their own script, never
 * flags, and each links to the same page in the other language.
 */
export function Masthead({ locale, path }: { locale: Locale; path: string }) {
  const t = copy[locale];
  return (
    <header className={styles.masthead}>
      <div className={styles.wrap}>
        <p className={styles.brand}>
          <span translate="no">{CUSTOMER[locale]}</span>
          <span className={styles.centre}>{t.centre}</span>
        </p>
        <nav aria-label={t.languageLabel} className={styles.lang}>
          <a
            href={localePath("en", path)}
            lang="en"
            hrefLang="en"
            aria-current={locale === "en" ? "page" : undefined}
          >
            English
          </a>
          <a
            href={localePath("hi", path)}
            lang="hi"
            hrefLang="hi"
            aria-current={locale === "hi" ? "page" : undefined}
          >
            हिन्दी
          </a>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ locale }: { locale: Locale }) {
  const t = copy[locale];
  return (
    <footer className={styles.footer}>
      <div className={styles.wrap}>
        <p>
          {withBrand(t.contact, CUSTOMER[locale])} {t.complaints}{" "}
          <a href={`mailto:${notice.fiduciary.grievanceEmail}`} translate="no">
            {notice.fiduciary.grievanceEmail}
          </a>
        </p>
        <p className={styles.disclaimer}>{t.disclaimer}</p>
      </div>
    </footer>
  );
}
