import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { listOrder } from "./opportunities";

const dialect = new PgDialect();

function rankSql(homeDistrict?: string, preference?: "nearby" | "regional" | "anywhere" | null) {
  const order = listOrder("travel", homeDistrict, preference);
  return dialect.sqlToQuery(order[0]);
}

describe("opportunity travel-sort ranks", () => {
  it("uses distinct local-first and region-first ranks for a usable home district", () => {
    const nearby = rankSql("Warwick", "nearby");
    const regional = rankSql("Warwick", "regional");

    expect(nearby.sql).toContain("district");
    expect(regional.sql).toContain("west midlands");
    expect(nearby.params).not.toEqual(regional.params);
    // Nearby ranks the home district ahead; regional ranks its wider region ahead.
    expect(nearby.sql).toMatch(/district.*THEN 0/s);
    expect(regional.sql).toMatch(/west midlands.*THEN 0.*district.*THEN 1/s);
  });

  it("does not give West Midlands listings a special rank without a usable home", () => {
    for (const preference of [undefined, "nearby", "regional"] as const) {
      const { sql, params } = rankSql(undefined, preference);

      // Both local/region predicates compile to FALSE; all GB listings share rank 0.
      expect(sql.match(/false/g)?.length).toBeGreaterThanOrEqual(2);
      expect(params).not.toContain("West Midlands");
      expect(sql).toContain('"opportunities"."country_code" = \'GB\' THEN');
      expect(params).toContain(0);
    }
  });
});
