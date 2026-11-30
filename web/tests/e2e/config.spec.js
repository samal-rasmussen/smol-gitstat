import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { FIXTURE, uploadFixture } from "./helpers.js";

test("setting an alias merges authors", async ({ page }) => {
  await uploadFixture(page);
  await page.getByRole("link", { name: "Config" }).click();
  const row = page.locator("tbody tr", { hasText: "Bobby Tables" });
  const alias = row.locator('input[data-kind="alias"]');
  await alias.fill("Bob");
  await alias.press("Tab");
  await page.getByRole("link", { name: "Graphs" }).click();
  await expect(page.locator("tbody tr td:first-child")).toHaveText(["Alice", "Bob"]);
});

test("config is kept per dataset", async ({ page }) => {
  await uploadFixture(page);
  await page.getByRole("link", { name: "Config" }).click();
  const alias = page
    .locator("tbody tr", { hasText: "Bobby Tables" })
    .locator('input[data-kind="alias"]');
  await alias.fill("Bob");
  await alias.press("Tab");

  // The same commits under other project names get their own, default config.
  const fixture = JSON.parse(await readFile(FIXTURE, "utf8"));
  fixture.projects[0].name = "gamma";
  await page.goto("/");
  await page.setInputFiles('input[type="file"]', {
    name: "other.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await page.getByRole("button", { name: "Go to graphs" }).click();
  await expect(page.locator("tbody tr td:first-child")).toHaveText([
    "Alice",
    "Bob",
    "Bobby Tables",
  ]);

  // Loading the first dataset again brings its alias back, also after a reload.
  await uploadFixture(page);
  await page.reload();
  await page.getByRole("button", { name: "Go to graphs" }).click();
  await expect(page.locator("tbody tr td:first-child")).toHaveText(["Alice", "Bob"]);
});

test("Tab moves to the next alias after editing one", async ({ page }) => {
  await uploadFixture(page);
  await page.getByRole("link", { name: "Config" }).click();
  const aliases = page.locator('input[data-kind="alias"]');
  await aliases.nth(0).fill("Zed");
  await aliases.nth(0).press("Tab");
  await expect(page.locator('input[data-kind="exclude"]').nth(0)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(aliases.nth(1)).toBeFocused();
});
