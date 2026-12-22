import { expect, test } from "@playwright/test";

test("every UI primitive renders and responds", async ({ page }) => {
  await page.goto("/dev/components");
  await expect(page.getByLabel("Workflow name")).toBeVisible();

  await page.getByRole("button", { name: "Open dialog" }).click();
  await expect(page.getByRole("dialog", { name: "Delete draft?" })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Hover for tooltip" }).hover();
  await expect(page.getByRole("tooltip")).toHaveText("Validates the graph");

  await page.getByRole("button", { name: "Show toast" }).click();
  await expect(page.getByText("Draft saved")).toBeVisible();

  await page.getByRole("tab", { name: "Errors" }).click();
  await expect(page.getByText("No errors.")).toBeVisible();

  const html = page.locator("html");
  await page.getByRole("button", { name: "Toggle dark mode" }).click();
  await expect(html).not.toHaveClass(/dark/);
});
