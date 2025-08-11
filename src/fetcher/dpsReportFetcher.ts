import axios from 'axios';
import { ReportMeta, ReportScrapeResult, TabSnapshot } from '../types/report';
import { logger } from '../utils/logger';

/**
 * UNSTABLE: This module fetches data from dps.report's JSON API endpoint.
 *
 * WARNING: The downs and kills calculations may be incorrect.
 * This is an experimental feature and should be used with caution.
 *
 * TODO: Analyze the JSON structure to fix downs/kills calculations
 * TODO: Focus on allied gameplay data rather than enemy data
 */

export type FetchOptions = {
  timeoutMs?: number;
};

export async function fetchReport(
  url: string,
  opts: FetchOptions = {}
): Promise<ReportScrapeResult> {
  const timeoutMs = opts.timeoutMs ?? 30_000;

  // Extract the permalink from the URL
  const permalink = url.replace('https://dps.report/', '');
  const apiUrl = `https://dps.report/getJson?permalink=https://dps.report/${permalink}`;

  logger.error(`Fetching JSON from: ${apiUrl}`);

  try {
    const response = await axios.get(apiUrl, {
      timeout: timeoutMs,
      headers: {
        'User-Agent': 'Log-Tactician/1.0',
      },
    });

    const data = response.data;

    // Extract metadata from the JSON response
    const meta: ReportMeta = {
      url: url,
      timeStart: data.timeStart,
      timeEnd: data.timeEnd,
      evtcDuration: data.duration,
    };

    // Create tab snapshots from the JSON data - focused on key stats
    const tabs: TabSnapshot[] = [];

    // Damage Stats tab - extract key damage metrics
    if (data.targets && data.targets.length > 0) {
      const damageStats = data.targets
        .map((target: any) => {
          const dps = target.dpsAll?.[0] || {};
          return `${target.name}: ${dps.dps || 0} DPS, ${dps.damage || 0} total damage`;
        })
        .join('\n');

      tabs.push({
        name: 'Damage Stats',
        html: `<div class="damage-stats"><h3>Targets:</h3><pre>${damageStats}</pre></div>`,
      });
    }

    // Support Stats tab - extract boon strips, cleanses, and key support metrics
    if (data.players) {
      const playerStats = Object.entries(data.players)
        .map(([name, player]: [string, any]) => {
          const stats = player.statsAll?.[0] || {};
          const defenses = player.defenses?.[0] || {};
          const dps = player.dpsAll?.[0] || {};

          return `${name}:
  DPS: ${dps.dps || 0}
  Boon Strips: ${defenses.boonStrips || 0}
  Condition Cleanses: ${defenses.conditionCleanses || 0}
  Avg Boons: ${stats.avgBoons || 0}
  Times Downed: ${defenses.downCount || 0}
  Times Killed: ${defenses.deadCount || 0}`;
        })
        .join('\n\n');

      tabs.push({
        name: 'Support Stats',
        html: `<div class="support-stats"><h3>Player Metrics:</h3><pre>${playerStats}</pre></div>`,
      });
    }

    // Offensive Stats tab - extract team kills/downs
    // WARNING: This calculation may be incorrect - needs analysis of JSON structure
    if (data.players) {
      let totalTeamKills = 0;
      let totalTeamDowns = 0;
      let totalEnemyKills = 0;
      let totalEnemyDowns = 0;

      Object.values(data.players).forEach((player: any) => {
        const dps = player.dpsAll?.[0] || {};
        const defenses = player.defenses?.[0] || {};

        // Team kills/downs (from damage dealt) - UNSTABLE: may be incorrect
        totalTeamKills += dps.killed || 0;
        totalTeamDowns += dps.downed || 0;

        // Enemy kills/downs (from damage taken) - UNSTABLE: may be incorrect
        totalEnemyKills += defenses.deadCount || 0;
        totalEnemyDowns += defenses.downCount || 0;
      });

      const offensiveStats = `Team Performance:
  Our Kills: ${totalTeamKills}
  Our Downs: ${totalTeamDowns}
  Enemy Kills: ${totalEnemyKills}
  Enemy Downs: ${totalEnemyDowns}
  Duration: ${data.duration}
  Players: ${Object.keys(data.players || {}).length}
  Enemies: ${data.targets?.length || 0}`;

      tabs.push({
        name: 'Offensive Stats',
        html: `<div class="offensive-stats"><h3>Team Performance:</h3><pre>${offensiveStats}</pre></div>`,
      });
    }

    return { tabs, meta };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const statusText = error.response?.statusText;

      let errorMessage = `Failed to fetch data from dps.report API: ${status || 'Unknown'} ${statusText || ''}`;

      if (status === 404) {
        errorMessage += `\n\nThe report URL may be invalid or the data may not be available via the JSON API.`;
      } else if (status === 429) {
        errorMessage += `\n\nRate limit exceeded. Please wait a moment and try again.`;
      } else if (status && status >= 500) {
        errorMessage += `\n\ndps.report service is experiencing issues. Please try again later.`;
      }

      throw new Error(errorMessage);
    } else {
      throw new Error(
        `Failed to fetch data from dps.report API: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
}
