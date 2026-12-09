import { copy, type Locale } from "../../lib/i18n";
import { localePath } from "../../lib/site";
import { Masthead, SiteFooter } from "../Chrome";
import styles from "./NotFoundPage.module.css";

/** The Registry's 404: a plain statement, the likely reasons, and one way back. */
export function NotFoundPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  return (
    <>
      <Masthead locale={locale} path="/" />
      <main className={styles.wrap}>
        <p className={styles.code} aria-hidden="true">
          404
        </p>
        <h1 className={styles.title}>{t.notFoundTitle}</h1>
        <p className={styles.body}>{t.notFoundBody}</p>
        <a className={styles.back} href={localePath(locale, "/")}>
          {t.backHome}
        </a>
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
