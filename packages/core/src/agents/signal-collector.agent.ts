import { Injectable, Logger } from "@nestjs/common";
import { collectHackerNewsSignals } from "./sources/hackernews.source";
import { collectRedditSignals } from "./sources/reddit.source";
import { collectGitHubSignals } from "./sources/github.source";
import { collectGoogleNewsSignals, collectRssFeedSignals } from "./sources/rss.source";
import { RawSignal } from "./sources/types";

const DEFAULT_QUERIES = [
  "hiring manual process",
  "looking for automation",
  "spreadsheet workflow problem",
  "AI agency opportunity",
  "company raises funding AI adoption",
];

const TRACKED_RSS_FEEDS = (process.env.TRACKED_RSS_FEEDS ?? "").split(",").filter(Boolean);

@Injectable()
export class SignalCollectorAgent {
  private readonly logger = new Logger(SignalCollectorAgent.name);

  /** General market sweep across free, real-time, no-auth sources. */
  async collectMarketSignals(): Promise<RawSignal[]> {
    const tasks = DEFAULT_QUERIES.flatMap((q) => [
      collectHackerNewsSignals(q),
      collectRedditSignals(q),
      collectGitHubSignals(q),
      collectGoogleNewsSignals(q),
    ]);
    tasks.push(...TRACKED_RSS_FEEDS.map((url) => collectRssFeedSignals(url)));

    const results = await Promise.allSettled(tasks);
    const signals: RawSignal[] = [];
    for (const r of results) {
      if (r.status === "fulfilled") signals.push(...r.value);
      else this.logger.warn(`Signal source failed: ${r.reason}`);
    }
    return dedupeByUrl(signals);
  }

  /** Targeted sweep for a single company name/domain, used by one-click Company Analysis. */
  async collectCompanySignals(companyName: string): Promise<RawSignal[]> {
    const results = await Promise.allSettled([
      collectGoogleNewsSignals(companyName),
      collectHackerNewsSignals(companyName),
      collectRedditSignals(companyName),
      collectGitHubSignals(companyName),
    ]);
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
