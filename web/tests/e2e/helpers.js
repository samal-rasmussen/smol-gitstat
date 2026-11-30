import { expect } from "@playwright/test";
import { fileURLToPath } from "node:url";

export const FIXTURE = fileURLToPath(new URL("../fixtures/small.json", import.meta.url));

/** The fixture as a `?data=` URL relative to the page. */
export const FIXTURE_URL = "tests/fixtures/small.json";

/**
 * Open the app on a view with the fixture loaded through `?data=`.
 * @param {import('@playwright/test').Page} page
 * @param {string} [view]
 * @returns {Promise<void>}
 */
export async function openFixture(page, view = "graphs") {
  await page.goto(`/?data=${FIXTURE_URL}#/${view}`);
  await expect(page.locator("nav")).toContainText("2 projects · 20 commits");
}
