import { expect, test } from "@playwright/test";
import { FIXTURE_URL, openFixture } from "./helpers.js";

test("changing group-by changes the summary table", async ({ page }) => {
  await openFixture(page);
  await page.getByRole("link", { name: "Graphs" }).click();
  const names = page.locator("tbody tr td:first-child");
  await expect(names.first()).toHaveText("Alice");
  await page.getByLabel("Group by").selectOption("filetype");
  await expect(page).toHaveURL(/by=filetype/);
  await expect(names.first()).not.toHaveText("Alice");
  await expect(page.locator("tbody")).toContainText("js");
});

test("navigating away and back restores the view settings", async ({ page }) => {
  await openFixture(page);
  await page.getByRole("link", { name: "Graphs" }).click();
  await page.getByLabel("Group by").selectOption("filetype");
  await expect(page).toHaveURL(/by=filetype/);
  await page.getByRole("link", { name: "Commits" }).click();
  await expect(page).toHaveURL(/#\/commits/);
  await page.getByRole("link", { name: "Graphs" }).click();
  await expect(page).toHaveURL(/by=filetype/);
});

test("a new tab restores the kept settings but not the dates", async ({ context, page }) => {
  await openFixture(page);
  await page.getByRole("link", { name: "Graphs" }).click();
  await page.getByLabel("Group by").selectOption("filetype");
  await page.getByLabel("From").fill("2020-12-29");
  await expect(page).toHaveURL(/by=filetype.*from=2020-12-29/);
  const tab = await context.newPage();
  await tab.goto(`/?data=${FIXTURE_URL}#/graphs`);
  await expect(tab).toHaveURL(/by=filetype/);
  await expect(tab).not.toHaveURL(/from=/);
});
