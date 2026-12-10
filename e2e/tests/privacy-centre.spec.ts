import { expect, test } from "@playwright/test";
import {
  PC,
  expectAccessible,
  expectNoOverflow,
  watchConsole,
} from "./helpers";

test.describe("Privacy Centre (prototype on sample data)", () => {
  test("home: one h1, security headers, accessible, no overflow", async ({
    page,
  }) => {
    const errors = watchConsole(page);
    const res = await page.goto(PC, { waitUntil: "networkidle" });
    const h = res!.headers();
    expect(h["content-security-policy"]).toMatch(
      /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/,
    );
    expect(h["content-security-policy"]).not.toContain("unsafe-eval");
    expect(h["strict-transport-security"]).toBeTruthy();
    await expect(page.locator("h1")).toHaveCount(1);
    await expectAccessible(page);
    await expectNoOverflow(page, PC);
    expect(errors).toEqual([]);
  });

  test("the switch withdraws and grants with the same gesture, and a receipt prints", async ({
    page,
  }) => {
    await page.goto(PC, { waitUntil: "networkidle" });
    const sw = page.getByRole("switch", { name: "Improving the app" });
    await expect(sw).toHaveAttribute("aria-checked", "true");
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "false");
    await expect(page.locator("#receipt-title")).toContainText("No. 000004");
    await sw.focus();
    await page.keyboard.press("Space");
    await expect(sw).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("#receipt-title")).toContainText("No. 000005");
  });

  test("the chain verifies, and breaks exactly where it was edited", async ({
    page,
  }) => {
    await page.goto(PC, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Verify the chain" }).click();
    await expect(page.locator("#ledger [role=status]")).toHaveText(
      /All 3 links hold/,
    );
    await page.getByRole("button", { name: "Edit entry 2 to test it" }).click();
    await page.getByRole("button", { name: "Verify the chain" }).click();
    await expect(page.locator("#ledger [role=status]")).toHaveText(
      /Broken at entry 2/,
    );
  });

  test("the request tracker shows the legal clock, stamps and what was kept", async ({
    page,
  }) => {
    const errors = watchConsole(page);
    await page.goto(`${PC}/requests/RQ-2611-0042`, {
      waitUntil: "networkidle",
    });
    await expect(page.locator("h1")).toContainText(
      "We erased 3 kinds of your data",
    );
    await expect(page.getByRole("img", { name: /Day by day/ })).toBeVisible();
    await expect(page.getByText("Kept for now")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    await expectAccessible(page);
    expect(errors).toEqual([]);
  });

  test("Hindi pages declare lang=hi and keep the layout", async ({ page }) => {
    await page.goto(`${PC}/hi`, { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await expectNoOverflow(page, `${PC}/hi/requests/RQ-2612-0007`);
  });

  test("unknown pages get a real 404", async ({ page }) => {
    const res = await page.goto(`${PC}/requests/RQ-0000-0000`);
    expect(res!.status()).toBe(404);
  });
});
