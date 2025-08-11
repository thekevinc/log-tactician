import * as fs from 'fs';
import * as path from 'path';
import { ReportScrapeResult } from '../types/report';
import { logger } from './logger';

/**
 * Creates a standardized aggregated data format for multiple reports
 * called by scraper
 */
export function createAggregatedData(reports: ReportScrapeResult[]) {
  return {
    timestamp: new Date().toISOString(),
    count: reports.length,
    reports: reports,
  };
}

/**
 * Generates raw report aggregation combining metadata and report data sections
 * called by summarizeReports in summaizer.ts
 */
export function generateReportAggregation(reports: ReportScrapeResult[]) {
  const sections: string[] = [];

  reports.forEach((report, index) => {
    const perReport: string[] = [];

    // Print meta as-is if present
    if (report.meta) {
      perReport.push(
        `Report ${index + 1} — ${report.meta.url} (metadata):\n` +
          JSON.stringify(report.meta, null, 2)
      );
    }

    perReport.push(JSON.stringify(report.tabs, null, 2));

    sections.push(perReport.join('\n\n'));
  });

  return sections.join('\n\n---\n\n');
}

/**
 * Writes aggregated data to a file with consistent logging
 */
export function writeAggregatedData(data: any, outputPath: string) {
  const json = JSON.stringify(data, null, 2);
  fs.writeFileSync(path.resolve(process.cwd(), outputPath), json, 'utf8');
  logger.info(`Wrote ${data.count} reports to ${outputPath}`);
}

/**
 * Writes any JSON data to a file with optional description
 */
export function writeJsonToFile(data: any, outputPath: string, description?: string) {
  const json = JSON.stringify(data, null, 2);
  fs.writeFileSync(path.resolve(process.cwd(), outputPath), json, 'utf8');
  logger.info(`Wrote ${description || 'data'} to ${outputPath}`);
}

/**
 * Writes summary content to a file with consistent logging
 */
export function writeSummaryToFile(content: string, outputPath: string) {
  fs.writeFileSync(path.resolve(process.cwd(), outputPath), content, 'utf8');
  logger.info(`Wrote summary to ${outputPath}`);
}
