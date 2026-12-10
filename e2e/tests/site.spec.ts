import { expect, test } from "@playwright/test";
import {
  SITE,
  expectAccessible,
  expectNoOverflow,
  watchConsole,
} from "./helpers";

test.describe("Public site (launch checklist, journey.md §21)", () => {
  test("landing: one h1, description, canonical, OG image, structured data", async ({
    page,
  }) => {
    const errors = watchConsole(page);
    await page.goto(SITE, { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /AWS account/,
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `${SITE}`,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      /opengraph-image/,
    );
    const ld = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    expect(ld.join("")).toContain('"@type":"Organization"');
    await expectAccessible(page);
    await expectNoOverflow(page, SITE);
    expect(errors).toEqual([]);
  });

  test("robots.txt and sitemap.xml", async ({ request }) => {
    const robots = await (await request.get(`${SITE}/robots.txt`)).text();
    expect(robots).toContain("Disallow: /console");
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    const sitemap = await (await request.get(`${SITE}/sitemap.xml`)).text();
    expect(sitemap).toContain(`<loc>${SITE}/privacy</loc>`);
  });

  test("old addresses redirect with 301", async ({ request }) => {
    const res = await request.get(`${SITE}/privacy-policy`, {
      maxRedirects: 0,
    });
    expect(res.status()).toBe(301);
    expect(res.headers()["location"]).toContain("/privacy");
  });

  test("the OG image renders", async ({ request }) => {
    const res = await request.get(`${SITE}/opengraph-image`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  });

  test("privacy and contact pages have breadcrumbs and are accessible", async ({
    page,
  }) => {
    for (const path of ["/privacy", "/contact"]) {
      await page.goto(`${SITE}${path}`, { waitUntil: "networkidle" });
      await expect(
        page.getByRole("navigation", { name: "Breadcrumb" }),
      ).toBeVisible();
      await expect(page.locator("h1")).toHaveCount(1);
      await expectAccessible(page);
    }
  });

  test("the contact form explains every problem next to its field", async ({
    page,
  }) => {
    await page.goto(`${SITE}/contact`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.locator("#name-error")).toHaveText("Enter your name.");
    await expect(page.locator("#email-error")).toContainText(
      "Enter an email address",
    );
    await expect(page.getByLabel("Your name")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  test("a custom 404", async ({ page }) => {
    const res = await page.goto(`${SITE}/definitely-not-here`);
    expect(res!.status()).toBe(404);
    await expect(page.locator("h1")).toHaveText("We couldn’t find that page");
  });

  test("the console asks operators to sign in, and isn't indexed", async ({
    page,
  }) => {
    await page.goto(`${SITE}/console/sign-in`, { waitUntil: "networkidle" });
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    await expect(page.locator("h1")).toHaveText("Operator sign-in");
  });
});
