// Keep in sync with the WorkflowConfig.searchQueries default in prisma/schema.prisma
export const DEFAULT_SEARCH_QUERIES = [
  "hiring manual process",
  "looking for automation",
  "spreadsheet workflow problem",
  "AI agency opportunity",
  "company raises funding AI adoption",
];

export function defaultTrackedRssFeeds(): string[] {
  return (process.env.TRACKED_RSS_FEEDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

export interface PipelineSourceConfig {
  searchQueries: string[];
  trackedRssFeeds: string[];
  hackerNewsEnabled: boolean;
  redditEnabled: boolean;
  githubEnabled: boolean;
  rssEnabled: boolean;
}

export type PipelineSourceConfigInput = Partial<PipelineSourceConfig> | null | undefined;

/**
 * Resolves the effective pipeline source config, falling back to the
 * hardcoded defaults / TRACKED_RSS_FEEDS env var wherever a field is
 * missing or empty. Covers both workspaces with no WorkflowConfig row yet
 * and rows saved before these fields existed (migrated to `[]`/`true`).
 */
export function resolvePipelineSourceConfig(config: PipelineSourceConfigInput): PipelineSourceConfig {
  return {
    searchQueries: config?.searchQueries?.length ? config.searchQueries : DEFAULT_SEARCH_QUERIES,
    trackedRssFeeds: config?.trackedRssFeeds?.length ? config.trackedRssFeeds : defaultTrackedRssFeeds(),
    hackerNewsEnabled: config?.hackerNewsEnabled ?? true,
    redditEnabled: config?.redditEnabled ?? true,
    githubEnabled: config?.githubEnabled ?? true,
    rssEnabled: config?.rssEnabled ?? true,
  };
}
