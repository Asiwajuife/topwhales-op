import { XMLParser } from "fast-xml-parser";
import { RawSignal } from "./types";
import { fetchWithRetry } from "./retry";

const parser = new XMLParser({ ignoreAttributes: false });

interface RssItem {
  title?: string;
  link?: string;
  description?: string;
}

function stripHtml(input: string): string {
  return input.replace(/<[^>]*>/g, "").trim();
}

async function fetchRssItems(rssUrl: string): Promise<RssItem[]> {
  const res = await fetchWithRetry(rssUrl, { headers: { "User-Agent": "topwhales-op/1.0" } });
  const xml = await res.text();
  const parsed = parser.parse(xml);
  const items = parsed?.rss?.channel?.item;
  if (!items) return [];
  return Array.isArray(items) ? items : [items];
}

/** Google News RSS search — no API key required, genuinely real-time news indexing. */
export async function collectGoogleNewsSignals(query: string): Promise<RawSignal[]> {
  const items = await fetchRssItems(
    `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`,
  );
  return items
    .filter((i) => i.title && i.link)
    .map((i) => ({
      source: "google-news",
      url: i.link as string,
      title: i.title as string,
      content: stripHtml(i.description ?? i.title ?? ""),
    }));
}

/** Generic RSS fetcher for company blogs / press release feeds the user wants to track. */
export async function collectRssFeedSignals(feedUrl: string): Promise<RawSignal[]> {
  const items = await fetchRssItems(feedUrl);
  return items
    .filter((i) => i.title && i.link)
    .map((i) => ({
      source: "rss",
      url: i.link as string,
      title: i.title as string,
      content: stripHtml(i.description ?? i.title ?? ""),
    }));
}
