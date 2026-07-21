import { cosineSimilarity, embedText } from "./text-embedding";

describe("text-embedding", () => {
  it("produces a unit-norm vector for non-empty text", () => {
    const vec = embedText("Acme launches new automation platform for logistics teams");
    const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
    expect(norm).toBeCloseTo(1, 5);
  });

  it("returns an all-zero vector for empty/whitespace-only text", () => {
    const vec = embedText("   ");
    expect(vec.every((v) => v === 0)).toBe(true);
  });

  it("gives identical text a cosine similarity of 1", () => {
    const text = "Acme launches new automation platform for logistics teams";
    expect(cosineSimilarity(embedText(text), embedText(text))).toBeCloseTo(1, 5);
  });

  it("gives the same underlying story from two different outlets a high similarity", () => {
    const a = embedText(
      "Acme raises $40M Series B to automate logistics paperwork\n" +
        "Acme Inc, a startup building AI tools for freight logistics, announced a $40 million Series B round led by Example Ventures. The company says its platform automates manual paperwork for freight brokers.",
    );
    const b = embedText(
      "Logistics automation startup Acme lands $40 million\n" +
        "Acme, a freight logistics startup, has raised a $40 million Series B led by Example Ventures. Acme's platform automates the manual paperwork that freight brokers currently handle by hand.",
    );
    expect(cosineSimilarity(a, b)).toBeGreaterThan(0.65);
  });

  it("gives unrelated headlines a low similarity", () => {
    const a = embedText("Acme launches new automation platform for logistics teams");
    const b = embedText("Local bakery wins award for best sourdough bread in the region");
    expect(cosineSimilarity(a, b)).toBeLessThan(0.3);
  });

  it("is order-insensitive (bag-of-words) — word order doesn't change the result", () => {
    const a = embedText("automation platform for logistics teams");
    const b = embedText("logistics teams platform for automation");
    expect(cosineSimilarity(a, b)).toBeCloseTo(1, 5);
  });

  it("is case-insensitive and punctuation-insensitive", () => {
    const a = embedText("Acme launches new automation platform!");
    const b = embedText("acme launches new automation platform");
    expect(cosineSimilarity(a, b)).toBeCloseTo(1, 5);
  });

  it("cosineSimilarity handles vectors of different lengths without throwing", () => {
    expect(() => cosineSimilarity([1, 0, 0], [1, 0])).not.toThrow();
  });
});
