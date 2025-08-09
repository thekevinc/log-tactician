export type ReportMeta = {
  url: string;
  timeStart?: string;
  timeEnd?: string;
  evtcDuration?: string;
  instanceStart?: string;
  instanceIP?: string;
  arcVersion?: string;
  gw2Build?: string;
  triggerId?: string;
  encounterId?: string;
  mapId?: string;
  parser?: string;
  recordedBy?: string;
  recordedAccountBy?: string;
  usedExtensions?: string[];
};

export type TabSnapshot = {
  name: string;
  textContent: string;
  html?: string;
};

export type ReportScrapeResult = {
  meta: ReportMeta;
  tabs: TabSnapshot[];
  rawText: string;
};

export type SummaryOptions = {
  format?: "markdown" | "discord" | "json";
  audience?: "player" | "commander" | "developer";
};

export type SummaryResult = {
  model: string;
  outputFormat: "markdown" | "discord" | "json";
  content: string;
};