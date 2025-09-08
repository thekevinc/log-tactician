export type ReportMeta = {
  url: string;
  timeStart?: string;
  timeEnd?: string;
  evtcDuration?: string;
};

export type TabSnapshot = {
  name: string;
  html?: string;
  description?: string;
};

export type ReportScrapeResult = {
  meta?: ReportMeta;
  tabs: TabSnapshot[];
};

export type SummaryOptions = {
  format?: 'markdown' | 'discord' | 'json' | 'pdf';
  audience?: 'player' | 'commander' | 'developer';
  dataSource?: 'scraped' | 'api';
};

export type SummaryResult = {
  model: string;
  outputFormat: 'markdown' | 'discord' | 'json' | 'pdf';
  content: string;
};
