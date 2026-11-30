import { expect, test } from "@playwright/test";
import { FIXTURE_URL, openFixture } from "./helpers.js";

test("?data= loads that dataset into the graphs", async ({ page }) => {
  await page.goto(`/?data=${FIXTURE_URL}`);
  await expect(page.getByRole("heading", { name: "Graphs" })).toBeVisible();
  await expect(page.locator("tbody tr td:first-child")).toHaveText([
    "Alice",
    "Bob",
    "Bobby Tables",
  ]);
});

test("?data= stays in the URL, so a reload loads the data again", async ({ page }) => {
  await openFixture(page);
  expect(page.url()).toContain(`data=${FIXTURE_URL}`);
  await page.reload();
  await expect(page.locator("nav")).toContainText("2 projects · 20 commits");
});

test("without ?data= the data views say how to get data", async ({ page }) => {
  await page.goto("/#/commits");
  await expect(page.getByRole("heading", { name: "No data" })).toBeVisible();
  await expect(page).toHaveURL(/#\/commits$/);
  await expect(page.getByRole("alert")).toBeHidden();
  await page.getByRole("link", { name: "About" }).click();
  await expect(page.getByRole("heading", { name: "About" })).toBeVisible();
});

test("?data= with a bad URL shows why", async ({ page }) => {
  await page.goto("/?data=missing.json#/graphs");
  await expect(page.getByRole("heading", { name: "No data" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText(
    "Could not load missing.json: fetching it failed with 404.",
  );
});

test("?data= shows a loading placeholder until the data is in", async ({ page }) => {
  /** @type {() => void} */
  let release = () => {};
  const held = new Promise((resolve) => (release = () => resolve(undefined)));
  await page.route(`**/${FIXTURE_URL}`, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(`/?data=${FIXTURE_URL}#/graphs`);
  await expect(page.locator("main")).toHaveText(`Loading ${FIXTURE_URL}…`);
  release();
  await expect(page.getByRole("heading", { name: "Graphs" })).toBeVisible();
});
