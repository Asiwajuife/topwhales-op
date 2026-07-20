import { RawSignal } from "./types";
import { fetchWithRetry } from "./retry";

interface RedditChild {
  data: {
    title: string;
    selftext: string;
    permalink: string;
  };
}

/** Reddit's public JSON search endpoint — read-only, no auth required for public subreddits. */
export async function collectRedditSignals(query: string): Promise<RawSignal[]> {
  const res = await fetchWithRetry(
    `https://www.reddit.com/search.json?q=${encodeURIComponent(query)}&sort=new&limit=20`,
    { headers: { "User-Agent": "topwhales-op/1.0" } },
  );
  const data = (await res.json()) as { data: { children: RedditChild[] } };

  return data.data.children.map((c) => ({
    source: "reddit",
    url: `https://reddit.com${c.data.permalink}`,
    title: c.data.title,
    content: c.data.selftext || c.data.title,
  }));
}
