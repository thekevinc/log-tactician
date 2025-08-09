import puppeteer, { Browser, Page } from "puppeteer";
import { ReportMeta, ReportScrapeResult, TabSnapshot } from "../types/report";

export type ScrapeOptions = {
  headless?: boolean;
  timeoutMs?: number;
  slowMoMs?: number;
};

async function ensureLoaded(page: Page, timeoutMs: number) {
  await page.waitForSelector("body", { timeout: timeoutMs });
  // Wait for Angular-driven content to settle
  await page.waitForNetworkIdle({ timeout: timeoutMs });
}

async function extractMeta(page: Page, url: string): Promise<ReportMeta> {
  return await page.evaluate((pageUrl) => {
    const text = document.body.innerText;

    function matchField(label: string): string | undefined {
      const pattern = new RegExp(`${label}\\s*:\\s*([^\n]+)`);
      const m = text.match(pattern);
      return m?.[1]?.trim();
    }

    // Try to parse "Used Extensions: ..." as a list
    const usedExtensionsText = matchField("Used Extensions");
    const usedExtensions = usedExtensionsText
      ? usedExtensionsText
          .split("|")
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

    return {
      url: pageUrl,
      timeStart: matchField("Time Start"),
      timeEnd: matchField("Time End"),
      evtcDuration: matchField("EVTC Duration"),
      instanceStart: matchField("Instance Start"),
      instanceIP: matchField("Instance IP"),
      arcVersion: matchField("ARC"),
      gw2Build: matchField("GW2 Build"),
      triggerId: matchField("Trigger ID"),
      encounterId: matchField("Encounter ID"),
      mapId: matchField("Map ID"),
      parser: matchField("Generated with") || matchField("parser"),
      recordedBy: matchField("File recorded by"),
      recordedAccountBy: matchField("recordedAccountBy"),
      usedExtensions,
    } as any;
  }, url);
}

async function clickTabByName(page: Page, tabLabel: string, timeoutMs: number): Promise<boolean> {
  const selector = 'a,button';
  const clicked = await page.evaluate((label, sel) => {
    const candidates = Array.from(document.querySelectorAll(sel));
    const target = candidates.find((el) => (el as HTMLElement).innerText.trim().toLowerCase() === label.trim().toLowerCase());
    if (target) {
      (target as HTMLElement).click();
      return true;
    }
    // Try partial match
    const partial = candidates.find((el) => (el as HTMLElement).innerText.toLowerCase().includes(label.trim().toLowerCase()));
    if (partial) {
      (partial as HTMLElement).click();
      return true;
    }
    return false;
  }, tabLabel, selector);

  if (clicked) {
    // Give Angular time to swap the view
    await new Promise((resolve) => setTimeout(resolve, 500));
    await page.waitForNetworkIdle({ timeout: timeoutMs }).catch(() => {});
  }

  return clicked;
}

async function snapshotCurrentTab(page: Page, name: string): Promise<TabSnapshot> {
  const { textContent, html } = await page.evaluate(() => {
    const main = document.querySelector("main") || document.body;
    return {
      textContent: main.innerText,
      html: main.innerHTML,
    };
  });
  return { name, textContent, html };
}

export async function scrapeReport(url: string, opts: ScrapeOptions = {}): Promise<ReportScrapeResult> {
  const headless = opts.headless ?? true;
  const timeoutMs = opts.timeoutMs ?? 30_000;
  const slowMoMs = opts.slowMoMs ?? 0;

  const browser: Browser = await puppeteer.launch({
    headless: headless as any,
    slowMo: slowMoMs,
    // Helpful for WSL/CI environments
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    await ensureLoaded(page, timeoutMs);

    const meta = await extractMeta(page, url);

    const tabsToTry = [
      // Common tabs
      "Damage Stats",
      "Offensive Stats",
      "Support Stats",
    ];

    const snapshots: TabSnapshot[] = [];

    for (const name of tabsToTry) {
      await clickTabByName(page, name, timeoutMs);
      const snap = await snapshotCurrentTab(page, name);
      snapshots.push(snap);
    }

    const rawText = snapshots.map((s) => `==== ${s.name} ===\n${s.textContent}`).join("\n\n");

    return { meta, tabs: snapshots, rawText };
  } finally {
    await browser.close();
  }
}