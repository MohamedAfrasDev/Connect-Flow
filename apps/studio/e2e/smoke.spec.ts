import { expect, test } from "@playwright/test";

test("landing page links into the demo organization shell", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "ConnectFlow Studio" })).toBeVisible();
  await page.getByRole("link", { name: /Open demo organization/ }).click();
  await expect(page.getByRole("navigation", { name: "Organization" })).toBeVisible();
});
