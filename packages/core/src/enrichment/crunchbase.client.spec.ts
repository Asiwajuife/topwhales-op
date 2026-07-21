import { CrunchbaseClient } from "./crunchbase.client";

describe("CrunchbaseClient", () => {
  let fetchMock: jest.Mock;
  let client: CrunchbaseClient;

  beforeEach(() => {
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
    client = new CrunchbaseClient();
  });

  it("posts a search request with the API key in the X-cb-user-key header, not the URL", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ entities: [] }) });

    await client.lookupCompany("Acme Inc", "cb-secret-key");

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.crunchbase.com/v4/data/searches/organizations",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "X-cb-user-key": "cb-secret-key" }),
      }),
    );
    const [url] = fetchMock.mock.calls[0];
    expect(url).not.toContain("cb-secret-key");
  });

  it("returns null when the search yields no entities", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ entities: [] }) });

    const result = await client.lookupCompany("Acme Inc", "cb-key");

    expect(result).toBeNull();
  });

  it("maps a matching entity's properties into the enrichment shape", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        entities: [
          {
            properties: {
              funding_total: { value_usd: 5_000_000 },
              num_employees_enum: "c_00051_00100",
              categories: [{ value: "SaaS" }, { value: "Fintech" }, { notValue: "ignored" }],
              short_description: "A fintech SaaS company.",
            },
          },
        ],
      }),
    });

    const result = await client.lookupCompany("Acme Inc", "cb-key");

    expect(result).toMatchObject({
      source: "crunchbase",
      fundingTotalUsd: 5_000_000,
      employeeRange: "c_00051_00100",
      categories: ["SaaS", "Fintech"],
      shortDescription: "A fintech SaaS company.",
    });
    expect(typeof result?.fetchedAt).toBe("string");
  });

  it("falls back to the plain funding_total value when value_usd isn't present", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ entities: [{ properties: { funding_total: { value: 1_000_000 } } }] }),
    });

    const result = await client.lookupCompany("Acme Inc", "cb-key");

    expect(result?.fundingTotalUsd).toBe(1_000_000);
  });

  it("returns null and does not throw when the HTTP response is not ok", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401 });

    const result = await client.lookupCompany("Acme Inc", "bad-key");

    expect(result).toBeNull();
  });

  it("returns null and does not throw when fetch itself rejects (network error)", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));

    const result = await client.lookupCompany("Acme Inc", "cb-key");

    expect(result).toBeNull();
  });

  it("returns null and does not throw when the response body doesn't match the expected shape", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ unexpected: "shape" }) });

    const result = await client.lookupCompany("Acme Inc", "cb-key");

    expect(result).toBeNull();
  });
});
