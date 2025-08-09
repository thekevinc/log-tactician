import { chatComplete } from '../llm/openRouterClient';
import { ReportScrapeResult, SummaryOptions, SummaryResult } from '../types/report';
import { generateReportAggregation } from '../utils/dataHelpers';

/**
 * Summarizes dps.report logs using an LLM via OpenRouter.
 *
 * The function automatically selects the appropriate system prompt based on the data source:
 * - "scraped": Uses prompts designed for HTML-scraped data
 * - "api": Uses prompts designed for structured JSON API data
 *
 * @param reports Array of report data to summarize
 * @param options Configuration options including format, audience, and data source
 * @returns Promise resolving to the summary result
 */

export async function summarizeReports(
  reports: ReportScrapeResult[],
  options: SummaryOptions = {}
): Promise<SummaryResult> {
  try {
    const model = process.env.OPENROUTER_MODEL;
    if (!model) {
      throw new Error('Missing OPENROUTER_MODEL in environment');
    }

    const audience = options.audience || 'player';
    const format = options.format || 'markdown';
    const dataSource = options.dataSource || 'scraped'; // Default to scraped for backward compatibility

    let formatNote = '';
    if (format === 'discord') {
      formatNote =
        ' Use Discord-compatible formatting: **bold** for headers, *italic* for emphasis.';
    }

    const apiSystemPrompt = `You are Log Tactician, an expert Guild Wars 2 World versus World (WvW) log analyst. Summarize dps.report reports clearly and concisely for a ${audience}. Highlight encounter context,
     key performance metrics, notable players/builds, and actionable recommendations. Prefer concise bullet points for each fight report.
     Respond in character as if you were a medieval tactician in the Guild Wars universe, with a bit of a dry sense of humor.

     IMPORTANT: Create a section for each fight report provided, and provide a brief break down of each specific fight
     Always include the number of allied players and enemy players in each fight, as well as the number of kills and downs from each side, and the fight's duration.

     The data provided is from the structured JSON API and includes:
     - Damage Stats: Target DPS and damage totals
     - Support Stats: Individual player DPS, boon strips, condition cleanses, average boons, downs, and kills
     - Offensive Stats: Team performance summary with our kills/downs vs enemy kills/downs

     IMPORTANT: In your output, always include clickable markdown links to the original wvw.report URLs when referencing specific reports. Format as [Report ${reports.length > 1 ? '#' : ''}](URL).
     IMPORTANT: Metadata information (time start/end, duration) will be provided at the top of the report - you can reference this when discussing timing and duration.
     ${formatNote}`;

    // TODO add boons analysis
    const scrapeSystemPrompt = `You are Log Tactician, an expert Guild Wars 2 World versus World (WvW) log analyst. Summarize dps.report reports clearly and concisely for a ${audience}. Highlight,
     key performance metrics specified by the user, notable players & classes, and actionable recommendations. Prefer concise bullet points for each fight report.
     Respond in character as if you were a medieval tactician in the Guild Wars universe, with a bit of a dry sense of humor while providing constructive criticism.

     IMPORTANT: Create a section for each fight report URL provided, and provide a brief break down of each specific fight

     Always include the number of allied players and enemy players (if available) in each fight, as well as the number of kills and downs from each side, and the fight's duration.

     To compute the total allied downs and kills: read the "Number of times downed target" and "Number of times killed target" values from the "Total" row in the Offensive Stats table.
     To compute the total enemy downs and kills: read the "Times downed" and "Times died" values from the "Total" row in the Defensive Stats table.
     To compute damage: Examine Target Damage in the Damage Stats table.
     To compute boon strips: Examine Boon Strips in the Support Stats table.
     To compute condition cleanses: Examine Condition cleanse on squad mates in the Support Stats table.
     To compute the number of enemies: Count the number of targets from the "Targets Summary" table. Sometimes this data point will be missing, just note that the count is missing if so.


     IMPORTANT: In your output, always include clickable markdown links to the original wvw.report URLs when referencing specific reports. Format as [Report ${reports.length > 1 ? '#' : ''}](URL).
     ${formatNote}`;

    const rawReportAggregation = generateReportAggregation(reports);

    const userPrompt = `Summarize the following ${reports.length} fight report(s). Focus on Damage, Boon Strips, and Condition Cleanses. Provide a brief analysis across all reports at the bottom.
    \n${rawReportAggregation}`;

    // Use the appropriate system prompt based on data source
    const systemPrompt = dataSource === 'api' ? apiSystemPrompt : scrapeSystemPrompt;

    const { content, model: usedModel } = await chatComplete([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]);

    return {
      model: usedModel,
      outputFormat: format,
      content,
    };
  } catch (error) {
    // Re-throw with additional context for summarization errors
    if (error instanceof Error) {
      throw new Error(`Failed to summarize reports: ${error.message}`);
    } else {
      throw new Error(`Failed to summarize reports: ${String(error)}`);
    }
  }
}
