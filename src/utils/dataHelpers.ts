import * as fs from 'fs';
import * as path from 'path';
import { ReportScrapeResult } from '../types/report';
import { logger } from './logger';
import { markdownToPdf } from './pdfConverter';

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
 * @param content The content to write
 * @param outputPath The output file path
 * @param format The output format (optional, defaults to text)
 */
export async function writeSummaryToFile(
  content: string,
  outputPath: string,
  format?: 'markdown' | 'discord' | 'json' | 'pdf'
) {
  const resolvedPath = path.resolve(process.cwd(), outputPath);

  if (format === 'pdf') {
    // For PDF format, convert markdown to PDF and write to file
    logger.info(`Converting content to PDF. Content length: ${content.length}`);
    const pdfBuffer = await markdownToPdf(content);
    logger.debug(`PDF buffer received. Length: ${pdfBuffer.length}, Type: ${typeof pdfBuffer}`);

    // Ensure the file has a .pdf extension
    if (!resolvedPath.toLowerCase().endsWith('.pdf')) {
      logger.warn(
        `Output path does not have .pdf extension: ${resolvedPath}, you probably need to rename it to open it`
      );
    }

    fs.writeFileSync(resolvedPath, pdfBuffer);
    logger.info(`Wrote PDF summary to ${outputPath} (${pdfBuffer.length} bytes)`);
  } else {
    // For other formats, write as text
    fs.writeFileSync(resolvedPath, content, 'utf8');
    logger.info(`Wrote summary to ${outputPath}`);
  }
}
