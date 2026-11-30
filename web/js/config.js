/**
 * The config store: the `Config` shape plus `reset()`. Config is stored per
 * dataset, under `config:` plus its sorted project names. `useConfigFor(data)`
 * merges that dataset's stored value over the defaults so new keys get
 * defaults. An `Alpine.effect` serialises the store on every change and
 * re-runs `dataset.rebuild`; it is the only place the dataset is rebuilt.
 */
import Alpine from "../vendor/alpine.esm.js";
import * as dataset from "./dataset.js";

/**
 * The current dataset's sorted project names as JSON, once one is loaded.
 * @type {string | null}
 */
let datasetId = null;

/**
 * A localStorage key scoped to the current dataset.
 * @param {string} prefix
 * @returns {string | null} The key, or null before a dataset is loaded.
 */
export function datasetKey(prefix) {
  return datasetId === null ? null : `${prefix}:${datasetId}`;
}

/** @type {Readonly<Config>} */
export const DEFAULTS = Object.freeze({
  dateBasis: "author",
  includeMergeCommits: false,
  includeFilePatterns: [],
  excludeFilePatterns: [],
  aliases: {},
  excludeAuthors: [],
  excludeCommits: [],
});

/**
 * A plain deep copy of a config, safe to keep outside the reactive proxy.
 * @param {Config} config
 * @returns {Config}
 */
function clone(config) {
  return {
    dateBasis: config.dateBasis,
    includeMergeCommits: config.includeMergeCommits,
    includeFilePatterns: [...config.includeFilePatterns],
    excludeFilePatterns: [...config.excludeFilePatterns],
    aliases: { ...config.aliases },
    excludeAuthors: [...config.excludeAuthors],
    excludeCommits: [...config.excludeCommits],
  };
}

/** @returns {ConfigStore} */
function configStore() {
  return /** @type {ConfigStore} */ (Alpine.store("config"));
}

/**
 * The stored config merged over the defaults. Unknown keys are dropped and
 * unreadable storage falls back to the defaults.
 * @returns {Config}
 */
function readStored() {
  const merged = clone(DEFAULTS);
  try {
    const key = datasetKey("config");
    const text = key === null ? null : localStorage.getItem(key);
    if (text === null) return merged;
    const parsed = /** @type {Record<string, unknown>} */ (JSON.parse(text));
    if (typeof parsed !== "object" || parsed === null) return merged;
    const target = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (merged));
    for (const key of Object.keys(DEFAULTS)) {
      if (key in parsed) target[key] = parsed[key];
    }
  } catch {
    // Fall through to the defaults.
  }
  return merged;
}

/**
 * Switch `$store.config` to a dataset's stored config. Call it after
 * `dataset.load`: the assigned arrays are always new, so this always triggers
 * the effect, which does the one rebuild.
 * @param {GitStatData} data
 * @returns {void}
 */
export function useConfigFor(data) {
  const names = data.projects.map((project) => project.name).sort();
  datasetId = JSON.stringify(names);
  Object.assign(configStore(), readStored());
}

/**
 * Register `$store.config` and start persisting it (boot step 3).
 * @returns {void}
 */
export function registerConfigStore() {
  Alpine.store("config", {
    ...readStored(),
    /** @this {ConfigStore} */
    reset() {
      Object.assign(this, clone(DEFAULTS));
    },
  });
  const store = configStore();
  Alpine.effect(() => {
    // Cloning reads every field, so the effect tracks all of them.
    const config = clone(store);
    const key = datasetKey("config");
    if (key !== null) localStorage.setItem(key, JSON.stringify(config));
    dataset.rebuild(config);
  });
}
