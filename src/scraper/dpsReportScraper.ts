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
    // Define XPath selectors for each tab
    const xpathSelectors: Record<string, string> = {
      'Damage Stats': '//*[@id="dps-table"]',
      'Offensive Stats': '//*[@id="off-table"]',
      'Defensive Stats': '//*[@id="def-table"]',
      'Support Stats': '//*[@id="sup-table"]',
      'Targets Summary': '//*[@id="content"]/div[2]/div[1]/div[3]/ul[1]',
      Buffs: '//*[@id="boon-stats-table"]',
    };

    let element: Element | null = null;
    let usedSelector = 'fallback';

    // Try XPath selector for the tab
    if (xpathSelectors[tabName]) {
      const xpath = xpathSelectors[tabName];
      const result = document.evaluate(
        xpath,
        document,
        null,
        XPathResult.FIRST_ORDERED_NODE_TYPE,
        null
      );
      element = result.singleNodeValue as Element;
      if (element) {
        // For table elements, check if we have complete structure
        if (element.tagName === 'TABLE') {
          console.log(`Table ${tabName} found, has tbody:`, !!element.querySelector('tbody'));
          console.log(`Table ${tabName} innerHTML length:`, element.innerHTML.length);
        }
        usedSelector = `xpath-${tabName.toLowerCase().replace(/\s+/g, '-')}`;
      }
    }

    // Fallback to main content if XPath not found
    if (!element) {
      console.log(`Could not find element for ${tabName} using XPath, snapshotting full page`);
      element = document.querySelector('main') || document.body;
      usedSelector = 'main-fallback';
    }

    const htmlElement = element as HTMLElement;

    return {
      html: htmlElement?.outerHTML || '',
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
      'Buffs', // Main buffs tab - contains sub-tabs for different buff types
      'Targets Summary', // HTML table for the snapshot has Xpath //*[@id="content"]/div[2]/div[1]/div[3]/ul[1]
    ];

    const snapshots: TabSnapshot[] = [];

    // Configuration for Buffs sub-tabs
    const buffsSubTabs = [
      {
        subTabName: 'Uptime',
        dataName: 'Boon Uptime',
        description: 'Boon uptime statistics on this individual player.',
      },
      {
        subTabName: 'Generation Squad',
        dataName: 'Boon Generation Squad',
        description:
          'Average boon contribution by this player to the entire squad, excluding self.',
      },
    ];

    for (const name of tabsToTry) {
      // TODO use HTML identifiers
      await clickTabByName(page, name, timeoutMs);

      // Special handling for Buffs tab - capture multiple sub-tabs
      if (name === 'Buffs') {
        for (const buffsSubTab of buffsSubTabs) {
          await clickTabByName(page, buffsSubTab.subTabName, timeoutMs);
          const snap = await snapshotCurrentTab(page, 'Buffs');
          snapshots.push({
            ...snap,
            name: buffsSubTab.dataName,
            description: buffsSubTab.description,
          });
        }
      } else {
        const snap = await snapshotCurrentTab(page, name);
        snapshots.push(snap);
      }
    }

    logger.info(`Finished scraping report ${url}`);
    logger.debug(JSON.stringify(snapshots));
    return { meta, tabs: snapshots };
  } finally {
    await browser.close();
  }
}
