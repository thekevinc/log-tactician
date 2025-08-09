import { Command } from "commander";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";
import { scrapeReport } from "../scraper/dpsReportScraper";
import { summarizeReports } from "../analysis/summarizer";
import { ReportScrapeResult } from "../types/report";

dotenv.config();

const program = new Command();
program
  .name("log-tactician")
  .description("Scrape and summarize Guild Wars 2 dps.report logs via OpenRouter")
  .version("0.1.0");

program
  .command("scrape")
  .description("Scrape a single dps.report URL and print JSON")
  .requiredOption("--url <url>", "dps.report URL")
  .option("--out <file>", "Write JSON to file instead of stdout")
  .action(async (opts) => {
    const result = await scrapeReport(opts.url, { headless: true });
    const json = JSON.stringify(result, null, 2);
    if (opts.out) {
      fs.writeFileSync(path.resolve(process.cwd(), opts.out), json, "utf8");
      console.log(`Wrote ${opts.out}`);
    } else {
      console.log(json);
    }
  });

function readUrlsFromFile(filePath: string): string[] {
  const text = fs.readFileSync(path.resolve(process.cwd(), filePath), "utf8");
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
}

program
  .command("summarize")
  .description("Scrape and summarize one or more dps.report URLs")
  .option("--url <url>", "Single dps.report URL")
  .option("--urls <urls>", "Comma-separated list of URLs")
  .option("--file <file>", "Path to file with URLs (one per line)")
  .option("--model <model>", "OpenRouter model to use")
  .option("--format <fmt>", "Output format: markdown|discord|json", "markdown")
  .option("--out <file>", "Write summary to file instead of stdout")
  .action(async (opts) => {
    const urls: string[] = [];
    if (opts.url) urls.push(opts.url);
    if (opts.urls) urls.push(...String(opts.urls).split(",").map((s: string) => s.trim()).filter(Boolean));
    if (opts.file) urls.push(...readUrlsFromFile(opts.file));

    if (urls.length === 0) {
      console.error("No URLs provided. Use --url, --urls, or --file");
      process.exit(1);
    }

    const reports: ReportScrapeResult[] = [];
    for (const url of urls) {
      console.error(`Scraping: ${url}`);
      const r = await scrapeReport(url, { headless: true });
      reports.push(r);
    }

    if (opts.model) process.env.OPENROUTER_MODEL = opts.model;

    const summary = await summarizeReports(reports, { format: opts.format });

    if (opts.out) {
      fs.writeFileSync(path.resolve(process.cwd(), opts.out), summary.content, "utf8");
      console.log(`Wrote ${opts.out}`);
    } else {
      console.log(summary.content);
    }
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(err);
  process.exit(1);
});