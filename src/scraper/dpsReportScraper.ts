import puppeteer, { Browser, Page } from 'puppeteer';
import { ReportMeta, ReportScrapeResult, TabSnapshot } from '../types/report';
import { logger } from '../utils/logger';

export type ScrapeOptions = {
  headless?: boolean;
  timeoutMs?: number;
  slowMoMs?: number;
};

async function ensureLoaded(page: Page, timeoutMs: number) {
  await page.waitForSelector('body', { timeout: timeoutMs });
  // Wait for Angular-driven content to settle
  await page.waitForNetworkIdle({ timeout: timeoutMs });
}

async function clickTabByName(page: Page, tabLabel: string, timeoutMs: number): Promise<boolean> {
  const selector = 'a,button';
  const clicked = await page.evaluate(
    (label, sel) => {
      const candidates = Array.from(document.querySelectorAll(sel));
      const target = candidates.find(
        el => (el as HTMLElement).innerText.trim().toLowerCase() === label.trim().toLowerCase()
      );
      if (target) {
        (target as HTMLElement).click();
        return true;
      }
      // Try partial match
      const partial = candidates.find(el =>
        (el as HTMLElement).innerText.toLowerCase().includes(label.trim().toLowerCase())
      );
      if (partial) {
        (partial as HTMLElement).click();
        return true;
      }
      return false;
    },
    tabLabel,
    selector
  );

  if (clicked) {
    // Give Angular time to swap the view
    await new Promise(resolve => setTimeout(resolve, 500));
    await page.waitForNetworkIdle({ timeout: timeoutMs }).catch(() => {});
  }

  return clicked;
}

async function snapshotCurrentTab(page: Page, name: string): Promise<TabSnapshot> {
  const { html, selectorUsed } = await page.evaluate(tabName => {
    // Function to find table container by looking for the table element and getting its parent container
    function findTableContainer(tableId: string): Element | null {
      const table = document.getElementById(tableId);
      if (!table) return null;

      // Look for a parent container that likely contains the full table structure
      let container = table.parentElement;
      while (container && container !== document.body) {
        // Check if this container looks like a table container (has table-like children)
        const hasTable =
          container.querySelector('table') ||
          container.querySelector('.table') ||
          container.querySelector('[class*="table"]');
        if (hasTable) {
          return container;
        }
        container = container.parentElement;
      }

      // If no good container found, return the table itself
      return table;
    }

    // Define table IDs for each tab
    const tableIds: Record<string, string> = {
      'Damage Stats': 'dps-table',
      'Offensive Stats': 'off-table',
      'Defensive Stats': 'def-table',
      'Support Stats': 'sup-table',
    };

    let element: Element | null = null;
    let usedSelector = 'fallback';

    // Try to find table container for standard tabs
    if (tableIds[tabName]) {
      element = findTableContainer(tableIds[tabName]);
      if (element) {
        usedSelector = `table-container(${tableIds[tabName]})`;
      }
    }

    // Special handling for Targets Summary
    if (!element && tabName === 'Targets Summary') {
      // Try multiple approaches for Targets Summary
      const selectors = [
        '#content > div:nth-child(2) > div:nth-child(1) > div:nth-child(3)',
        '.targets-summary',
        '[class*="targets"]',
      ];

      for (const selector of selectors) {
        element = document.querySelector(selector);
        if (element) {
          usedSelector = selector;
          break;
        }
      }

      // Try XPath as last resort
      if (!element) {
        const xpath = '//*[@id="content"]/div[2]/div[1]/div[3]/ul[1]';
        const result = document.evaluate(
          xpath,
          document,
          null,
          XPathResult.FIRST_ORDERED_NODE_TYPE,
          null
        );
        element = result.singleNodeValue as Element;
        if (element) {
          usedSelector = 'xpath-targets-summary';
        }
      }
    }

    // Fallback to main content if specific element not found
    if (!element) {
      logger.error(`Could not find element for ${tabName}, snapshotting full page`);
      element = document.querySelector('main') || document.body;
      usedSelector = 'main-fallback';
    }

    const htmlElement = element as HTMLElement;

    return {
      html: htmlElement?.innerHTML || '',
      selectorUsed: usedSelector,
    };
  }, name);

  logger.debug(`Tab "${name}" snapshot using selector: ${selectorUsed}`);

  return { name, html };
}

async function extractMeta(page: Page, url: string): Promise<ReportMeta> {
  return await page.evaluate(pageUrl => {
    const text = document.body.innerText;

    function matchField(label: string): string | undefined {
      const pattern = new RegExp(`${label}\\s*:\\s*([^\n]+)`);
      const m = text.match(pattern);
      return m?.[1]?.trim();
    }

    return {
      url: pageUrl,
      timeStart: matchField('Time Start'),
      timeEnd: matchField('Time End'),
      evtcDuration: matchField('EVTC Duration'),
    };
  }, url);
}

export async function scrapeReport(
  url: string,
  opts: ScrapeOptions = {}
): Promise<ReportScrapeResult> {
  const headless = opts.headless ?? true;
  const timeoutMs = opts.timeoutMs ?? 30_000;
  const slowMoMs = opts.slowMoMs ?? 0;

  const browser: Browser = await puppeteer.launch({
    headless: headless as any,
    slowMo: slowMoMs,
    // Helpful for WSL/CI environments
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
    await ensureLoaded(page, timeoutMs);

    const meta = await extractMeta(page, url);

    const tabsToTry = [
      // Common tabs
      'Damage Stats', // HTML table has for the snapshot has ID dps-table
      'Offensive Stats', // HTML table for the snapshot has ID off-table
      'Defensive Stats', // HTML table for the snapshot has ID def-table
      'Support Stats', // HTML table for the snapshot has ID sup-table
      'Targets Summary', // HTML table for the snapshot has Xpath //*[@id="content"]/div[2]/div[1]/div[3]/ul[1]
    ];

    const snapshots: TabSnapshot[] = [];

    for (const name of tabsToTry) {
      // TODO use HTML identifiers
      await clickTabByName(page, name, timeoutMs);
      const snap = await snapshotCurrentTab(page, name);
      snapshots.push(snap);
    }
    logger.info(`Finished scraping report ${url}`);
    logger.debug(JSON.stringify(snapshots));
    return { meta, tabs: snapshots };
  } finally {
    await browser.close();
  }
}
