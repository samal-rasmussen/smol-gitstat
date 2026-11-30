/**
 * Boot sequence: register the `x-view` directive, the stores and the view
 * components, load the dataset (switching the config store to that dataset's
 * stored config), start the router, then start Alpine. The dataset load is awaited before `start()` so the first render
 * already knows whether data exists.
 */
import Alpine from "../vendor/alpine.esm.js";
import { datasetKey, registerConfigStore, useConfigFor } from "./config.js";
import * as dataset from "./dataset.js";
import { startRouter } from "./router.js";
import { registerViewDirective } from "./view.js";
import { registerCommitsView } from "./views/commits.js";
import { registerConfigView } from "./views/config.js";
import { registerGraphsView } from "./views/graphs.js";

/**
 * Shallow, deliberate validation: the top-level shape, that
 * `projects` is an array, and that each commit has `hash`, `author.time`,
 * `committer.time` and a `files` array. Anything else is trusted.
 * @param {unknown} data
 * @returns {string | null} The reason validation failed, or null when it passed.
 */
function validate(data) {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return "the top level is not an object";
  }
  const { projects } = /** @type {{ projects?: unknown }} */ (data);
  if (!Array.isArray(projects)) return 'there is no "projects" array';
  for (const [i, project] of projects.entries()) {
    if (typeof project !== "object" || project === null) {
      return `projects[${i}] is not an object`;
    }
    const { commits } = /** @type {{ commits?: unknown }} */ (project);
    if (!Array.isArray(commits)) return `projects[${i}] has no "commits" array`;
    for (const [j, value] of commits.entries()) {
      const where = `projects[${i}].commits[${j}]`;
      if (typeof value !== "object" || value === null) return `${where} is not an object`;
      const commit = /** @type {Partial<Commit>} */ (value);
      if (typeof commit.hash !== "string") return `${where} has no "hash"`;
      if (typeof commit.author?.time !== "string") return `${where} has no "author.time"`;
      if (typeof commit.committer?.time !== "string") return `${where} has no "committer.time"`;
      if (!Array.isArray(commit.files)) return `${where} has no "files" array`;
    }
  }
  return null;
}

/**
 * Fetch, parse and validate a dataset, then load it.
 * @param {string} url
 * @param {boolean} missingIsEmpty When true, a 404 means there is no data
 *   rather than an error.
 * @returns {Promise<void>}
 * @throws {Error} With the reason when fetching, parsing or validation fails.
 */
async function loadUrl(url, missingIsEmpty) {
  const response = await fetch(url);
  if (missingIsEmpty && response.status === 404) return;
  if (!response.ok) throw new Error(`fetching it failed with ${response.status}`);
  /** @type {unknown} */
  let parsed;
  try {
    parsed = await response.json();
  } catch {
    throw new Error("it is not valid JSON");
  }
  const problem = validate(parsed);
  if (problem !== null) throw new Error(problem);
  const data = /** @type {GitStatData} */ (parsed);
  dataset.load(data);
  useConfigFor(data);
}

registerViewDirective(Alpine);
registerGraphsView(Alpine);
registerCommitsView(Alpine);
registerConfigView(Alpine);

Alpine.store("app", {
  dataVersion: 0,
  commitCount: 0,
  firstTime: 0,
  lastTime: 0,
  summary: "",
  loadError: "",
});

registerConfigStore();

// The CLI serves the dataset at this path next to the page (`DATA_URL_PATH`
// in src/index.js), so a reload fetches it again from the CLI's server, which
// has to be running for the page to work at all. The dev server and the tests
// have no such route and pick a file with `?data=<url>` instead; there, a 404
// on the default path just means no data.
const DEFAULT_DATA_URL = "gitstat_result.json";
const dataParam = new URL(location.href).searchParams.get("data");
const dataUrl = dataParam ?? DEFAULT_DATA_URL;

// Alpine has not started yet, so show progress with plain DOM. `x-view`
// replaces the placeholder with the first view.
const main = document.querySelector("main");
if (main !== null) {
  const placeholder = document.createElement("p");
  placeholder.setAttribute("aria-busy", "true");
  placeholder.textContent = `Loading ${dataUrl}…`;
  main.replaceChildren(placeholder);
}
try {
  await loadUrl(dataUrl, dataParam === null);
} catch (error) {
  const reason = error instanceof Error ? error.message : String(error);
  /** @type {AppStore} */ (Alpine.store("app")).loadError = `Could not load ${dataUrl}: ${reason}.`;
}

// Let the config effect rebuild the dataset before the first render.
await Alpine.nextTick();

startRouter(Alpine, dataset.hasData, datasetKey);

Alpine.start();
