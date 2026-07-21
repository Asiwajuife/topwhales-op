import { Injectable, Logger } from "@nestjs/common";

export interface CrunchbaseEnrichment {
  source: "crunchbase";
  fundingTotalUsd: number | null;
  employeeRange: string | null;
  categories: string[];
  shortDescription: string | null;
  fetchedAt: string;
}

const SEARCH_URL = "https://api.crunchbase.com/v4/data/searches/organizations";

/**
 * Thin wrapper around Crunchbase's Search API (organizations). Optional/paid — callers only invoke
 * this when a workspace has configured its own API key; a missing key is handled entirely by the
 * caller (this client has no fallback key of its own).
 *
 * Field mapping (funding_total, num_employees_enum, categories, short_description) is based on
 * Crunchbase's public API docs; the exact response envelope isn't fully documented publicly, so
 * parsing is defensive — a response shape that doesn't match what's expected here yields `null`
 * (treated as "no enrichment available") rather than throwing.
 */
@Injectable()
export class CrunchbaseClient {
  private readonly logger = new Logger(CrunchbaseClient.name);

  async lookupCompany(name: string, apiKey: string): Promise<CrunchbaseEnrichment | null> {
    try {
      const res = await fetch(SEARCH_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-cb-user-key": apiKey,
        },
        body: JSON.stringify({
          field_ids: ["identifier", "name", "funding_total", "num_employees_enum", "categories", "short_description"],
          query: [{ type: "predicate", field_id: "name", operator_id: "contains", values: [name] }],
          limit: 1,
        }),
      });

      if (!res.ok) {
        this.logger.warn(`Crunchbase lookup for "${name}" returned HTTP ${res.status}`);
        return null;
      }

      const data = await res.json();
      const properties = data?.entities?.[0]?.properties;
      if (!properties) return null;

      const categories: string[] = Array.isArray(properties.categories)
        ? properties.categories.map((c: { value?: string }) => c?.value).filter((v: unknown): v is string => typeof v === "string")
        : [];

      return {
        source: "crunchbase",
        fundingTotalUsd: properties.funding_total?.value_usd ?? properties.funding_total?.value ?? null,
        employeeRange: properties.num_employees_enum ?? null,
        categories,
        shortDescription: properties.short_description ?? null,
        fetchedAt: new Date().toISOString(),
      };
    } catch (err) {
      this.logger.warn(`Crunchbase lookup for "${name}" failed: ${(err as Error).message}`);
      return null;
    }
  }
}
