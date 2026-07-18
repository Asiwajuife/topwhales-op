import { SignalCollectorAgent } from "./signal-collector.agent";
import { collectHackerNewsSignals } from "./sources/hackernews.source";
import { collectRedditSignals } from "./sources/reddit.source";
import { collectGitHubSignals } from "./sources/github.source";
import { collectGoogleNewsSignals, collectRssFeedSignals } from "./sources/rss.source";

jest.mock("./sources/hackernews.source");
jest.mock("./sources/reddit.source");
jest.mock("./sources/github.source");
jest.mock("./sources/rss.source");

const mockHn = collectHackerNewsSignals as jest.Mock;
const mockReddit = collectRedditSignals as jest.Mock;
const mockGithub = collectGitHubSignals as jest.Mock;
const mockGoogleNews = collectGoogleNewsSignals as jest.Mock;
const mockRss = collectRssFeedSignals as jest.Mock;

describe("SignalCollectorAgent", () => {
  let agent: SignalCollectorAgent;

  beforeEach(() => {
    jest.clearAllMocks();
    mockHn.mockResolvedValue([]);
    mockReddit.mockResolvedValue([]);
    mockGithub.mockResolvedValue([]);
    mockGoogleNews.mockResolvedValue([]);
    mockRss.mockResolvedValue([]);
    agent = new SignalCollectorAgent();
  });

  it("skips a disabled source across every query during a market sweep", async () => {
    await agent.collectMarketSignals({
      searchQueries: ["a", "b"],
      trackedRssFeeds: [],
      hackerNewsEnabled: false,
      redditEnabled: true,
      githubEnabled: true,
      rssEnabled: true,
    });

    expect(mockHn).not.toHaveBeenCalled();
    expect(mockReddit).toHaveBeenCalledTimes(2);
    expect(mockGithub).toHaveBeenCalledTimes(2);
    expect(mockGoogleNews).toHaveBeenCalledTimes(2);
  });

  it("does not fetch tracked RSS feeds when rssEnabled is false, even if feeds are configured", async () => {
    await agent.collectMarketSignals({
      searchQueries: ["a"],
      trackedRssFeeds: ["https://example.com/feed.xml"],
      hackerNewsEnabled: true,
      redditEnabled: true,
      githubEnabled: true,
      rssEnabled: false,
    });

    expect(mockRss).not.toHaveBeenCalled();
  });

  it("fetches tracked RSS feeds when rssEnabled is true", async () => {
    await agent.collectMarketSignals({
      searchQueries: [],
      trackedRssFeeds: ["https://example.com/feed.xml", "https://example.com/other.xml"],
      hackerNewsEnabled: false,
      redditEnabled: false,
      githubEnabled: false,
      rssEnabled: true,
    });

    expect(mockRss).toHaveBeenCalledTimes(2);
    expect(mockRss).toHaveBeenCalledWith("https://example.com/feed.xml");
    expect(mockRss).toHaveBeenCalledWith("https://example.com/other.xml");
  });

  it("falls back to default queries when given a config missing the new fields (pre-migration row)", async () => {
    await agent.collectMarketSignals({ generateServicePackages: true } as never);

    expect(mockHn.mock.calls.length).toBeGreaterThan(0);
    expect(mockGoogleNews.mock.calls.length).toBeGreaterThan(0);
  });

  it("falls back to defaults entirely when called with no config (undefined)", async () => {
    await agent.collectMarketSignals();

    expect(mockHn.mock.calls.length).toBeGreaterThan(0);
  });

  it("respects source toggles for a company-targeted sweep, keeping Google News always on", async () => {
    await agent.collectCompanySignals("Acme Inc", {
      searchQueries: [],
      trackedRssFeeds: [],
      hackerNewsEnabled: false,
      redditEnabled: false,
      githubEnabled: true,
      rssEnabled: true,
    });

    expect(mockHn).not.toHaveBeenCalled();
    expect(mockReddit).not.toHaveBeenCalled();
    expect(mockGithub).toHaveBeenCalledWith("Acme Inc");
    expect(mockGoogleNews).toHaveBeenCalledWith("Acme Inc");
  });
});
