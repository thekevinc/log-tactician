# Log Tactician

CLI (and future Chrome extension) to scrape and summarize Guild Wars 2 dps.report logs using an LLM via OpenRouter.

## Quick start

1. Install dependencies

```bash
npm install
```

2. Configure environment

Create a `.env` file based on `.env.example`:

```
OPENROUTER_API_KEY=your_api_key_here
# Optional: used as headers per OpenRouter best practices
OPENROUTER_SITE_URL=https://github.com/your/repo
OPENROUTER_APP_NAME=log-tactician
OPENROUTER_MODEL=anthropic/claude-3.5-sonnet
```

3. Run single-report summary

```bash
npm run summarize -- --url https://dps.report/XXXX-YYYY
```

4. Summarize multiple reports

```bash
npm run summarize -- --urls https://dps.report/AAA,https://dps.report/BBB
# or from file (one URL per line)
npm run summarize -- --file reports.txt
```

5. Scrape only (debug)

```bash
npm run scrape -- --url https://dps.report/XXXX-YYYY --out scraped.json
```

## Notes
- Uses Puppeteer to navigate AngularJS tabs on `dps.report` and scrape content.
- Summarization uses OpenRouter Chat Completions API. Provide `OPENROUTER_API_KEY`.
- The site is dynamic; scraping selectors are resilient but may need tweaks over time.