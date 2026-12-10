import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const PC = "http://localhost:4001";
export const SITE = "http://localhost:4000";

/** Collects console errors and CSP violations for the whole test. */
export function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !/status of 404/.test(m.text()))
      errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** No sideways page scroll at the widths DESIGN.md §10 lists. */
export async function expectNoOverflow(page: Page, url: string) {
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(url, { waitUntil: "networkidle" });
    const scroll = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(scroll, `${url} at ${width}px`).toBeLessThanOrEqual(width);
  }
}

/** WCAG 2.2 AA (DESIGN.md §11): no serious or critical axe violations. */
export async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  const bad = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(bad.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
}
