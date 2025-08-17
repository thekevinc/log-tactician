import { Command } from 'commander';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { summarizeReports, summarizeReportsIteratively } from '../analysis/summarizer';
import { fetchReport } from '../fetcher/dpsReportFetcher';
import { scrapeReport } from '../scraper/dpsReportScraper';
import { ReportScrapeResult } from '../types/report';
import {
  createAggregatedData,
  generateReportAggregation,
  writeAggregatedData,
  writeSummaryToFile,
} from '../utils/dataHelpers';
import { logger } from '../utils/logger';

dotenv.config();

const program = new Command();
program
  .name('log-tactician')
  .description('Scrape and summarize Guild Wars 2 dps.report logs via OpenRouter')
  .version('0.1.0')
  .option('--debug', 'Enable debug logging');

// Enable debug logging if --debug flag is used
program.hook('preAction', thisCommand => {
  if (thisCommand.opts().debug) {
    logger.enableDebug();
  }
});

program
  .command('scrape')
  .description('Scrape dps.report URL(s) and save data')
  .option('--url <url>', 'Single dps.report URL')
  .option('--urls <urls>', 'Comma-separated list of URLs')
  .requiredOption('--out <file>', 'Output file for scraped data')
  .option('--api', 'Use JSON API instead of web scraping')
  .action(async opts => {
    const urls: string[] = [];
    if (opts.url) urls.push(opts.url);
    if (opts.urls)
      urls.push(
        ...String(opts.urls)
          .split(',')
          .map((s: string) => s.trim())
          .filter(Boolean)
      );

    if (urls.length === 0) {
      logger.error('No URLs provided. Use --url or --urls');
      process.exit(1);
    }

    const reports: ReportScrapeResult[] = [];
    for (const url of urls) {
      if (opts.api) {
        logger.info(`Fetching (API mode): ${url}`);
        const r = await fetchReport(url);
        reports.push(r);
      } else {
        logger.info(`Scraping: ${url}`);
        const r = await scrapeReport(url, { headless: true });
        reports.push(r);
      }
    }

    // const aggregatedData = createAggregatedData(reports);
    // testing what the summarizer is doing
    const aggregatedData = generateReportAggregation(reports);
    writeAggregatedData(aggregatedData, opts.out);
  });

program
  .command('fetch')
  .description('Fetch dps.report URL(s) via JSON API')
  .option('--url <url>', 'Single dps.report URL')
  .option('--urls <urls>', 'Comma-separated list of URLs')
  .requiredOption('--out <file>', 'Output file for fetched data')
  .action(async opts => {
    const urls: string[] = [];
    if (opts.url) urls.push(opts.url);
    if (opts.urls)
      urls.push(
        ...String(opts.urls)
          .split(',')
          .map((s: string) => s.trim())
          .filter(Boolean)
      );

    if (urls.length === 0) {
      logger.error('No URLs provided. Use --url or --urls');
      process.exit(1);
    }

    const reports: ReportScrapeResult[] = [];
    for (const url of urls) {
      logger.info(`Fetching: ${url}`);
      const r = await fetchReport(url);
      reports.push(r);
    }

    const aggregatedData = createAggregatedData(reports);
    writeAggregatedData(aggregatedData, opts.out);
  });

program
  .command('summarize')
  .description('Scrape and summarize dps.report URL(s)')
  .option('--url <url>', 'Single dps.report URL')
  .option('--urls <urls>', 'Comma-separated list of URLs')
  .option('--local <file>', 'Path to local JSON file with scraped data (maybe unstable)')
  .option('--model <model>', 'OpenRouter model to use')
  .option('--format <fmt>', 'Output format: markdown|discord|json|pdf', 'markdown')
  .option('--out <file>', 'Write summary to file instead of stdout (required for PDF format)')
  .option('--api', 'Use dps.report JSON API instead of web scraping (Not yet implemented)')
  .option(
    '--legacy',
    'Use legacy non-iterative processing (processes all reports together, unstable)'
  )
  .action(async opts => {
    if (opts.format === 'pdf' && !opts.out) {
      logger.error('PDF format requires an output file. Use --out <file>');
      process.exit(1);
    }

    let reports: ReportScrapeResult[] = [];

    if (opts.local) {
      // Load from local file
      const filePath = path.resolve(process.cwd(), opts.local);
      if (!fs.existsSync(filePath)) {
        logger.error(`File not found: ${opts.local}`);
        process.exit(1);
      }

      const fileData = fs.readFileSync(filePath, 'utf8');
      let data: any;
      try {
        data = JSON.parse(fileData);
      } catch (error) {
        logger.error(`Invalid JSON in file: ${opts.local}`);
        process.exit(1);
      }

      // Handle both single report and aggregated data formats
      if (data.reports && Array.isArray(data.reports)) {
        reports = data.reports;
        logger.info(`Loaded ${reports.length} reports from aggregated data`);
      } else if (Array.isArray(data)) {
        reports = data;
        logger.info(`Loaded ${reports.length} reports from array`);
      } else {
        reports = [data];
        logger.info(`Loaded 1 report from single report data`);
      }
    } else {
      // Scrape/fetch from URLs
      const urls: string[] = [];
      if (opts.url) urls.push(opts.url);
      if (opts.urls)
        urls.push(
          ...String(opts.urls)
            .split(',')
            .map((s: string) => s.trim())
            .filter(Boolean)
        );

      if (urls.length === 0) {
        logger.error('No URLs provided. Use --url, --urls, or --local');
        process.exit(1);
      }

      for (const url of urls) {
        if (opts.api) {
          logger.info(`Fetching (API mode): ${url}`);
          const r = await fetchReport(url);
          reports.push(r);
        } else {
          logger.info(`Scraping: ${url}`);
          const r = await scrapeReport(url, { headless: true });
          reports.push(r);
        }
      }
    }

    if (opts.model) process.env.OPENROUTER_MODEL = opts.model;

    // Choose summarization method based on --legacy flag
    // Default to iterative processing (better for token limits and accuracy)
    const summary = opts.legacy
      ? await summarizeReports(reports, {
          format: opts.format,
          dataSource: opts.api ? 'api' : 'scraped',
        })
      : await summarizeReportsIteratively(reports, {
          format: opts.format,
          dataSource: opts.api ? 'api' : 'scraped',
        });

    if (opts.out) {
      // Pass the format to writeSummaryToFile to handle PDF conversion
      await writeSummaryToFile(summary.content, opts.out, opts.format);
    } else {
      logger.info(summary.content);
    }
  });

program.parseAsync(process.argv).catch(err => {
  // Clean up error output for better readability
  if (err.message) {
    console.error(`\n❌ Error: ${err.message}`);
  } else {
    console.error(`\n❌ An unexpected error occurred:`, err);
  }
  process.exit(1);
});
