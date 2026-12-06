import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.fn();
const poolConfigs: unknown[] = [];

vi.mock("pg", () => ({
  Pool: vi.fn().mockImplementation(function MockPool(this: { query: typeof queryMock }, config: unknown) {
    poolConfigs.push(config);
    this.query = queryMock;
  })
}));

import { getPostgresPool, resetPostgresPoolForTest, runPostgresQuery } from "./postgres";

describe("postgres", () => {
  const originalUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    resetPostgresPoolForTest();
    queryMock.mockReset();
    poolConfigs.length = 0;
  });

  afterEach(() => {
    if (originalUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalUrl;
    }
  });

  it("returns null without DATABASE_URL and caches pools per URL with local vs remote SSL", async () => {
    delete process.env.DATABASE_URL;
    expect(getPostgresPool()).toBeNull();
    expect(await runPostgresQuery("SELECT 1")).toBeNull();

    const localPool1 = getPostgresPool("postgresql://user:pass@localhost:5432/milet");
    const localPool2 = getPostgresPool("postgresql://user:pass@localhost:5432/milet");
    expect(localPool1).toBe(localPool2);
    expect(poolConfigs[0]).toMatchObject({ ssl: false });

    process.env.DATABASE_URL = "postgresql://user:pass@pg.railway.internal:5432/milet";
    queryMock.mockResolvedValue({ rows: [{ ok: 1 }], rowCount: 1 });

    const first = await runPostgresQuery("SELECT $1::int AS ok", [1]);
    const second = await runPostgresQuery("SELECT 2");
    expect(first?.rows[0]).toEqual({ ok: 1 });
    expect(second?.rowCount).toBe(1);
    expect(poolConfigs[1]).toMatchObject({ ssl: { rejectUnauthorized: false } });
    // First call runs schema ensure + query (2 calls); second reuses ensured flag (+1 call)
    expect(queryMock).toHaveBeenCalledTimes(3);
  });
});
