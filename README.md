# Log Tactician

A powerful tool for analyzing Guild Wars 2 DPS reports using AI-powered insights. Log Tactician scrapes DPS reports from dps.report, extracts key statistics, and provides intelligent analysis through LLM integration.

## Features

- **DPS Report Scraping**: Automatically extracts data from dps.report URLs
- **Multi-tab Support**: Captures Damage Stats, Offensive Stats, Defensive Stats, Support Stats, and Targets Summary
- **AI-Powered Analysis**: Integrates with OpenRouter for intelligent log analysis
- **Robust Error Handling**: Built-in retry policies and comprehensive error handling
- **Flexible Configuration**: Environment-based configuration for API keys and models

## Prerequisites

- Node.js 18+
- npm or yarn
- OpenRouter API key (for AI analysis features)

## Installation

1. Clone the repository:

```bash
git clone <repository-url>
cd log-tactician
```

2. Install dependencies:

```bash
npm install
```

3. Copy the environment template and configure your settings:

```bash
cp env.example .env
```

4. Edit `.env` with your configuration:

```env
# OpenRouter Configuration
OPENROUTER_API_KEY=your_api_key_here
OPENROUTER_MODEL=gpt-3.5-turbo
OPENROUTER_SITE_URL=https://your-site.com
OPENROUTER_APP_NAME=log-tactician
```

## Usage

### Command Line Interface

The main CLI tool provides several commands for analyzing DPS reports:

```bash
# Analyze a single DPS report (iterative processing by default)
npm run cli -- analyze --url <dps-report-url>
# or
npm run cli -- analyze --urls <url1,url2,url3>

# Use legacy non-iterative processing for all reports together (may hit token limits)
npm run cli -- analyze --legacy --urls <url1,url2,url3>

# Scrape a report without AI analysis
npm run cli -- scrape --url <dps-report-url>

# Get help
npm run cli -- --help
```

### Programmatic Usage

```typescript
import { scrapeReport } from './src/scraper/dpsReportScraper';
import { chatComplete } from './src/llm/openRouterClient';

// Scrape a DPS report
const result = await scrapeReport('https://dps.report/abc123');

// Analyze with AI
const analysis = await chatComplete([
  { role: 'system', content: 'You are a GW2 raid analysis expert.' },
  { role: 'user', content: `Analyze this DPS report: ${JSON.stringify(result)}` },
]);
```

## Configuration Options

### Scraping Options

- `headless`: Run browser in headless mode (default: true)
- `timeoutMs`: Request timeout in milliseconds (default: 30000)
- `slowMoMs`: Delay between browser actions (default: 0)

### AI Analysis Options

- `model`: Override default OpenRouter model
- `referer`: Custom referer for API requests
- `appName`: Application name for API tracking
- `--legacy`: Use legacy non-iterative processing (defaults to iterative processing for better token management)

## Architecture

```
src/
├── analysis/          # AI analysis and summarization
├── cli/              # Command line interface
├── fetcher/          # Data fetching utilities
├── llm/              # OpenRouter integration with retry logic
├── scraper/          # DPS report web scraping
├── types/            # TypeScript type definitions
└── utils/            # Utility functions and logging
```

## Error Handling

The application includes robust error handling:

- **Retry Logic**: Automatic retries for transient failures (5xx errors, rate limits)
- **Exponential Backoff**: Intelligent retry delays with jitter to prevent thundering herd
- **Empty Response Detection**: Retries when APIs return empty content
- **Detailed Error Messages**: Comprehensive error context for debugging

## Development

### Building

```bash
# Build TypeScript
npm run build

# Watch mode
npm run build:watch
```

### Linting

```bash
# Check code quality
npm run lint

# Auto-fix issues
npm run lint:fix
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

## License

TBA

## Support

For issues and questions:

- Create an issue in the repository
- Check the existing documentation
- Review error logs for troubleshooting information
