declare const Chart: typeof import("chart.js").Chart;

/** The small reactive values in `$store.app`. */
interface AppStore {
  dataVersion: number;
  commitCount: number;
  firstTime: number;
  lastTime: number;
  summary: string;
  /** Why the `?data=` dataset could not be loaded, or "". */
  loadError: string;
}

/** `$store.config`: the `Config` shape plus its actions. */
interface ConfigStore extends Config {
  reset(): void;
}
