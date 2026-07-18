import { Injectable, Logger } from "@nestjs/common";
import { collectHackerNewsSignals } from "./sources/hackernews.source";
import { collectRedditSignals } from "./sources/reddit.source";
import { collectGitHubSignals } from "./sources/github.source";
import { collectGoogleNewsSignals, collectRssFeedSignals } from "./sources/rss.source";
import { RawSignal } from "./sources/types";
import { PipelineSourceConfigInput, resolvePipelineSourceConfig } from "./sources/pipeline-source-config";

@Injectable()
export class SignalCollectorAgent {
  private readonly logger = new Logger(SignalCollectorAgent.name);

  /** General market sweep across free, real-time, no-auth sources. */
  async collectMarketSignals(sourceConfig?: PipelineSourceConfigInput): Promise<RawSignal[]> {
    const config = resolvePipelineSourceConfig(sourceConfig);

    const tasks: Promise<RawSignal[]>[] = [];
    for (const q of config.searchQueries) {
      if (config.hackerNewsEnabled) tasks.push(collectHackerNewsSignals(q));
      if (config.redditEnabled) tasks.push(collectRedditSignals(q));
      if (config.githubEnabled) tasks.push(collectGitHubSignals(q));
      tasks.push(collectGoogleNewsSignals(q));
    }
    if (config.rssEnabled) {
      tasks.push(...config.trackedRssFeeds.map((url) => collectRssFeedSignals(url)));
    }

    const results = await Promise.allSettled(tasks);
    const signals: RawSignal[] = [];
    for (const r of results) {
      if (r.status === "fulfilled") signals.push(...r.value);
      else this.logger.warn(`Signal source failed: ${r.reason}`);
    }
    return dedupeByUrl(signals);
  }

  /** Targeted sweep for a single company name/domain, used by one-click Company Analysis. */
  async collectCompanySignals(companyName: string, sourceConfig?: PipelineSourceConfigInput): Promise<RawSignal[]> {
    const config = resolvePipelineSourceConfig(sourceConfig);

    const tasks: Promise<RawSignal[]>[] = [collectGoogleNewsSignals(companyName)];
    if (config.hackerNewsEnabled) tasks.push(collectHackerNewsSignals(companyName));
    if (config.redditEnabled) tasks.push(collectRedditSignals(companyName));
    if (config.githubEnabled) tasks.push(collectGitHubSignals(companyName));

    const results = await Promise.allSettled(tasks);
    const signals: RawSignal[] = [];
    for (const r of results) {
      if (r.status === "fulfilled") signals.push(...r.value.map((s) => ({ ...s, companyName })));
      else this.logger.warn(`Company signal source failed: ${r.reason}`);
    }
    return dedupeByUrl(signals);
  }
}

function dedupeByUrl(signals: RawSignal[]): RawSignal[] {
  const seen = new Set<string>();
  return signals.filter((s) => {
    if (seen.has(s.url)) return false;
    seen.add(s.url);
    return true;
  });
}
