const EMBEDDING_DIMENSIONS = 128;

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** FNV-1a — fast, deterministic, no dependency. Only used to bucket tokens, not for security. */
function hashToken(token: string): number {
  let hash = 2166136261;
  for (let i = 0; i < token.length; i++) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Lightweight bag-of-words "embedding" via the hashing trick: each token is hashed into one of
 * EMBEDDING_DIMENSIONS buckets and counted, then the vector is L2-normalized. No external API
 * call, no new dependency, no vector DB — just a fixed-length number[] that two similar texts
 * (e.g. the same news story from different outlets) will produce a high cosine similarity for,
 * since they share most of the same keywords/entities.
 */
export function embedText(text: string): number[] {
  const vector = new Array(EMBEDDING_DIMENSIONS).fill(0);
  for (const token of tokenize(text)) {
    vector[hashToken(token) % EMBEDDING_DIMENSIONS] += 1;
  }
  const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0));
  if (norm === 0) return vector;
  return vector.map((v) => v / norm);
}

/** Vectors from embedText() are already L2-normalized, so their dot product equals cosine similarity. */
export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return dot;
}
