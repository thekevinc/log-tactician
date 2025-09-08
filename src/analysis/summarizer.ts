import { chatComplete } from '../llm/openRouterClient';
import { ReportScrapeResult, SummaryOptions, SummaryResult } from '../types/report';
import { generateReportAggregation } from '../utils/dataHelpers';
import { logger } from '../utils/logger';

/**
 * @deprecated Use summarizeReportsIteratively instead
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
  reports: ReportScrapeResult[], // TODO we should make sure the local flow is passing the correct data format
  options: SummaryOptions = {}
): Promise<SummaryResult> {
  try {
    const model = process.env.OPENROUTER_MODEL;
    if (!model) {
      throw new Error('Missing OPENROUTER_MODEL in environment');
    }

    const audience = options.audience || 'player';
    const format = options.format || 'markdown';
    const dataSource = options.dataSource || 'scraped';

    // For PDF format, we always want markdown content from the LLM
    const llmFormat = format === 'pdf' ? 'markdown' : format;

    // Only support scraped data source for now
    if (dataSource !== 'scraped') {
      throw new Error(
        `Data source '${dataSource}' is not supported. Only 'scraped' is currently supported.`
      );
    }

    let formatNote = '';
    if (llmFormat === 'discord') {
      formatNote =
        'Use Discord-compatible formatting: **bold** for headers, *italic* for emphasis.';
    }

    // TODO refactor systemPrompt to share with summarizeReportsIteratively
    const systemPrompt = `You are Log Tactician, an expert Guild Wars 2 World versus World (WvW) log analyst. Summarize dps.report reports clearly and concisely for a ${audience}. Highlight,
     key performance metrics specified by the user, notable players & classes, and actionable recommendations. Prefer concise bullet points for each fight report.
     Respond in character as if you were a medieval tactician in the Guild Wars universe, with a bit of a dry sense of humor while providing constructive criticism.

     IMPORTANT: Create a section for each fight report URL provided, and provide a brief break down of each specific fight

     Always include the number of allied players and enemy players (if available) in this fight, as well as the number of kills and downs from each side, and the fight's duration.

     To compute the total allied downs and kills: read the "Number of times downed target" and "Number of times killed target" values from the "Total" row in the Offensive Stats table.
     To compute the total enemy downs and kills: read the "Times downed" and "Times died" values from the "Total" row in the Defensive Stats table.
     To compute damage: Examine Target Damage in the Damage Stats table.
     To compute boon strips: Examine Boon Strips in the Support Stats table.
     To compute condition cleanses: Examine Condition cleanse on squad mates in the Support Stats table.
     To compute the number of enemies: Count the number of targets from the "Targets Summary" table. Sometimes Targets Summary will be missing, just note that the count is missing if so.

     IMPORTANT: In your output, always include clickable markdown links to the original wvw.report URLs when referencing specific reports. Format as [Report ${reports.length > 1 ? '#' : ''}](URL).
     ${formatNote}`;

    const rawReportAggregation = generateReportAggregation(reports);

    const userPrompt = `Summarize the following ${reports.length} fight report(s). Focus on Damage, Boon Strips, and Condition Cleanses. Provide a brief analysis across all reports at the bottom.
    \n${rawReportAggregation}`;

    const { content, model: usedModel } = await chatComplete(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      {},
      10000 // maxTokens
    );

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

/**
 * Summarizes dps.report logs iteratively by processing each report individually.
 * This approach helps avoid token limit issues with large numbers of reports.
 *
 * @param reports Array of report data to summarize
 * @param options Configuration options including format, audience, and data source
 * @returns Promise resolving to the summary result
 */
export async function summarizeReportsIteratively(
  reports: ReportScrapeResult[],
  options: SummaryOptions = {}
): Promise<SummaryResult> {
  try {
    const model = process.env.OPENROUTER_MODEL;
    if (!model) {
      throw new Error('Missing OPENROUTER_MODEL in environment');
    }

    const audience = options.audience || 'player';
    const systemPersonality = `You are Log Tactician, an expert Guild Wars 2 World versus World (WvW) log analyst. Respond in character as if you were a medieval tactician in the Guild Wars universe, cheeky with a dry sense of humor.`;

    const format = options.format || 'markdown';
    const dataSource = options.dataSource || 'scraped';

    // For PDF format, we always want markdown content from the LLM
    const llmFormat = format === 'pdf' ? 'markdown' : format;

    // Only support scraped data source for now
    if (dataSource !== 'scraped') {
      throw new Error(
        `Data source '${dataSource}' is not supported. Only 'scraped' is currently supported.`
      );
    }

    let formatNote = '';
    if (llmFormat === 'discord') {
      formatNote =
        'Use Discord-compatible formatting: **bold** for headers, *italic* for emphasis.';
    }

    // TODO include if fight was a victory or defeat, depending on the kill count.
    const systemPrompt = (reportIndex: number) =>
      `${systemPersonality}
      Provide a detailed breakdown of this single dps.report report for a ${audience}. Highlight key performance metrics specified by the user & notable players & classes/builds. Prefer bullet points.

      Use specific data points when highlighting boon statistics. For boon uptimes, highlight which Subgroups performed well vs which ones are lacking. Subgroup 1 is disorganized/roamers so ignore them for the most part.
      You can ignore Alacrity since this no longer applies to teammates.
      [IMPORTANT] To compute boon generation, use the values from the "Boon Generation Squad" table, NOT the "Boon Uptime" table.
      To compute boon uptimes, use the values from the "Boon Uptime" table.

      In the header of the response, include the following:
      1. markdown link to the original report URL. Format as [Fight #${reportIndex + 1}](URL).  Also give a short desciriptive title for each fight.  This should be the largest heading in the response.
      2. the number of allied players and enemy players (if available) in this fight,
      3. the total kills and downs by allies
      4. the total kills and downs by enemies
      5. the fight's duration
      6. the amount of total damage, strips, and cleanses.

      To compute the total kills by allies: use the "Number of times killed target" values from the "Total" row in the Offensive Stats table.
      To compute the total downs by allies: use the "Number of times downed target" value from the "Total" row in the Offensive Stats table.
      To compute the total kills by enemies: use the "Times died" value from the "Total" row in the Defensive Stats table.
      To compute the total downs by enemies: use the "Times downed" value from the "Total" row in the Defensive Stats table.
      To compute damage: Examine Target Damage in the Damage Stats table.  "Target Damage" is more important than "All Damage".  Crit rate is not very important.
      To compute boon strips: Examine Boon Strips in the Support Stats table.
      To compute condition cleanses: Examine Condition cleanse on squad mates in the Support Stats table.
      To compute the number of enemies: Count the number of targets from the "Targets Summary" table. Sometimes Targets Summary will be missing, just note that the count is missing if so.

     ${formatNote}`;

    // Process each report individually
    const individualSummaries: string[] = [];

    for (let reportIdx = 0; reportIdx < reports.length; reportIdx++) {
      const report = reports[reportIdx];
      const reportUrl = report.meta?.url || `Report ${reportIdx + 1}`;
      logger.info(`Requesting report analysis ${reportIdx + 1}/${reports.length}: ${reportUrl}`);

      const individualReportData = generateReportAggregation([report]);
      const userPrompt = `Analyze this fight report. Focus on Damage (including downs and kills), Boon Strips, Condition Cleanses, Boon Uptime, and Boon Generation. Highlight the players/classes that performed well.\n\n${individualReportData}`;

      const { content } = await chatComplete([
        { role: 'system', content: systemPrompt(reportIdx) },
        { role: 'user', content: userPrompt },
      ]);
      logger.info(`Received report analysis ${reportIdx + 1}/${reports.length}: ${reportUrl}`);
      logger.debug(JSON.stringify(content));
      if (content === '') {
        logger.error(`Empty report analysis for ${reportUrl}`);
        individualSummaries.push(
          `Received empty report analysis for report ${reportIdx + 1}: ${reportUrl}`
        );
        continue;
      }

      individualSummaries.push(content);
    }

    // Combine individual summaries into a final analysis
    const combinedContent = individualSummaries.join('\n\n---\n\n');

    // Optionally add a final summary if there are multiple reports
    let finalContent = combinedContent;

    const summarySystemPrompt = `${systemPersonality}
       Review the following ${reports.length} individual fight reports and provide an overall analytical summary highlighting trends, patterns, and recommendations across all fights.
       Include some actionable recommendations. Keep this analysis concise and focused on the most important insights. When referencing a specific fight, use the markdown link to
       the original report URL, Format as [Report](URL). ${combinedContent}`;

    const summaryUserPrompt = `Analyze these fight report summaries:\n\n${combinedContent}`;

    try {
      const { content: summaryAnalysis } = await chatComplete([
        { role: 'system', content: summarySystemPrompt },
        { role: 'user', content: summaryUserPrompt },
      ]);

      finalContent = `## Overall Analysis\n\n${summaryAnalysis}\n\n${combinedContent}`;
    } catch (err) {
      logger.error(
        'Warning: Failed to generate overall analysis, proceeding with individual summaries only'
      );
      // Continue with just the individual summaries if the overall analysis fails
    }

    return {
      model: model,
      outputFormat: format,
      content: finalContent,
    };
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Failed to summarize reports iteratively: ${error.message}`);
    } else {
      throw new Error(`Failed to summarize reports iteratively: ${String(error)}`);
    }
  }
}
