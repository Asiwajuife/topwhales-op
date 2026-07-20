import { RawSignal } from "./types";
import { fetchWithRetry } from "./retry";

interface GhIssue {
  title: string;
  body: string | null;
  html_url: string;
}

/** GitHub public REST search — finds issues/discussions describing manual workflows or automation gaps. */
export async function collectGitHubSignals(query: string): Promise<RawSignal[]> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  const res = await fetchWithRetry(
    `https://api.github.com/search/issues?q=${encodeURIComponent(query)}+in:title,body&sort=created&order=desc&per_page=20`,
    { headers },
  );
  const data = (await res.json()) as { items: GhIssue[] };

  return (data.items ?? []).map((i) => ({
    source: "github",
    url: i.html_url,
    title: i.title,
    content: i.body ?? i.title,
  }));
}
