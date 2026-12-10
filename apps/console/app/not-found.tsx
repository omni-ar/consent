import { SiteFooter, SiteHeader } from "../components/site/Chrome";

/** The custom 404 (§21 item 9): plain words and a way back. */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="page-wrap">
        <div className="prose" style={{ paddingBlock: "var(--s-16)" }}>
          <p className="meta">404</p>
          <h1>We couldn’t find that page</h1>
          <p>The address may be mistyped, or the page may have moved.</p>
          <p>
            <a href="/">Go to the home page</a> or{" "}
            <a href="/contact">tell us what you were looking for</a>.
          </p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
