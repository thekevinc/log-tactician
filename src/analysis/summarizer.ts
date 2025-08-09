import { ReportScrapeResult, SummaryOptions, SummaryResult } from "../types/report";
import { chatComplete } from "../llm/openRouterClient";

export async function summarizeReports(
  reports: ReportScrapeResult[],
  options: SummaryOptions = {}
): Promise<SummaryResult> {
  const model = process.env.OPENROUTER_MODEL || "deepseek/deepseek-chat-v3-0324:free";
  const audience = options.audience || "player";
  const format = options.format || "markdown";

  const system = `You are Log Tactician, an expert Guild Wars 2 World versus World (WvW) log analyst. Summarize dps.report report clearly and concisely for a ${audience}. Highlight encounter context,
   key performance metrics, notable players/builds, and actionable recommendations. Prefer concise bullet points. Take into account the duration of the fight, per minute stats are more useful than total stats.
   Respond in character as if you were a medieval tactician, with a bit of a dry sense of humor.
   
   IMPORTANT: When referencing reports in your output, always include markdown links to the original wvw.report URLs. Format them as [Report Name](URL).`;

  const inputBundle = reports.map((r, idx) => ({
    index: idx + 1,
    url: r.meta.url,
    meta: r.meta,
    text: r.rawText.slice(0, 50000), // reduce from 180k to 50k to avoid token limits
  }));

  // Simplify format instructions to avoid confusion
  let formatNote = "";
  if (format === "discord") {
    formatNote = " Use Discord-compatible formatting: **bold** for headers, *italic* for emphasis.";
  }

  const user = `Summarize the following ${reports.length} report(s) from dps.report. Focus on Damage, Strips, Cleanses, and Boon Stacks/Uptimes. Then provide an aggregated trend analysis across all reports.
    
    IMPORTANT: In your output, always include clickable markdown links to the original wvw.report URLs when referencing specific reports. Format as [Report ${reports.length > 1 ? '#' : ''}](URL).${formatNote}
    
    ` + inputBundle.map((b) => `Report ${b.index} — ${b.url}\nMeta: ${JSON.stringify(b.meta, null, 2)}\nContent:\n${b.text}`).join("\n\n---\n\n");

  const { content, model: usedModel } = await chatComplete([
    { role: "system", content: system },
    { role: "user", content: user },
  ]);

  return {
    model: usedModel,
    outputFormat: format,
    content,
  };
}
