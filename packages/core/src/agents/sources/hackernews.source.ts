import { RawSignal } from "./types";
import { fetchWithRetry } from "./retry";

interface HnHit {
  title: string;
  url: string | null;
  story_text: string | null;
  objectID: string;
}

/** Hacker News via the public Algolia search API — no key required. */
export async function collectHackerNewsSignals(query: string): Promise<RawSignal[]> {
  const res = await fetchWithRetry(
    `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=20`,
  );
  const data = (await res.json()) as { hits: HnHit[] };

  return data.hits
    .filter((h) => h.title)
    .map((h) => ({
      source: "hackernews",
      url: h.url ?? `https://news.ycombinator.com/item?id=${h.objectID}`,
      title: h.title,
      content: h.story_text ?? h.title,
    }));
}
