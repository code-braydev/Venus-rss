import { describe, expect, it, vi } from "vitest";
import { discover, getRss, venusFetcher, type VenusLikeClient } from "../src/index.js";

const RSS = `<rss><channel><title>Via Venus</title></channel></rss>`;

describe("venusFetcher", () => {
  it("adapts a Venus-style client for getRss", async () => {
    const get = vi.fn(async () => ({ ok: true, status: 200, data: RSS }));
    const feed = await getRss("https://x.test/feed", {
      fetcher: venusFetcher({ get } as VenusLikeClient),
      headers: { "X-Token": "abc" },
    });

    expect(feed.title).toBe("Via Venus");
    const [url, config] = get.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(url).toBe("https://x.test/feed");
    expect(config.responseType).toBe("text");
    expect((config.headers as Record<string, string>)["x-token"]).toBe("abc");
    expect(config.signal).toBeInstanceOf(AbortSignal);
  });

  it("surfaces Venus failures as HTTP_ERROR", async () => {
    const client: VenusLikeClient = {
      get: async () => ({ ok: false, status: 404, error: "Not found", data: null }),
    };
    await expect(getRss("https://x.test", { fetcher: venusFetcher(client) })).rejects.toMatchObject({
      code: "HTTP_ERROR",
      status: 404,
    });
  });

  it("treats non-string data (and a missing status) as an empty body", async () => {
    const client: VenusLikeClient = {
      get: async () => ({ ok: true, data: { not: "text" } }),
    };
    await expect(getRss("https://x.test", { fetcher: venusFetcher(client) })).rejects.toMatchObject({
      code: "EMPTY_BODY",
    });

    const failing: VenusLikeClient = { get: async () => ({ ok: false }) };
    await expect(getRss("https://x.test", { fetcher: venusFetcher(failing) })).rejects.toMatchObject({
      code: "NETWORK_ERROR",
    });
  });

  it.each([
    ["TIMEOUT", 408, "TIMEOUT"],
    ["ABORTED", 499, "ABORTED"],
    ["NETWORK_ERROR", 0, "NETWORK_ERROR"],
  ])("maps Venus %s failures", async (errorCode, status, code) => {
    const fetcher = venusFetcher({
      get: async () => ({ ok: false, status, errorCode, error: "boom", data: null }),
    });
    await expect(getRss("https://x.test", { fetcher })).rejects.toMatchObject({ code });
    await expect(discover("https://x.test", { fetcher })).rejects.toMatchObject({ code });
  });

  it("tells exhausted network retries apart from an exhausted HTTP 503", async () => {
    const failWith = (data: unknown) =>
      venusFetcher({
        get: async () => ({ ok: false, status: 503, errorCode: "RETRY_EXHAUSTED", data }),
      });
    await expect(getRss("https://x.test", { fetcher: failWith(null) })).rejects.toMatchObject({
      code: "NETWORK_ERROR",
    });
    await expect(getRss("https://x.test", { fetcher: failWith("unavailable") })).rejects.toMatchObject({
      code: "HTTP_ERROR",
      status: 503,
    });
  });

  it("reports TIMEOUT when the getRss timeout aborts a Venus request", async () => {
    const fetcher = venusFetcher({
      get: (_url, config) =>
        new Promise((resolve) => {
          config?.signal?.addEventListener("abort", () =>
            resolve({ ok: false, status: 499, errorCode: "ABORTED" }),
          );
        }),
    });
    await expect(getRss("https://x.test", { fetcher, timeout: 10 })).rejects.toMatchObject({
      code: "TIMEOUT",
    });
  });

  it("works with discover()", async () => {
    const html = `<link rel="alternate" type="application/rss+xml" href="/feed.xml">`;
    const found = await discover("https://x.test/blog", {
      fetcher: venusFetcher({ get: async () => ({ ok: true, status: 200, data: html }) }),
    });
    expect(found).toEqual([{ title: undefined, url: "https://x.test/feed.xml", type: "rss" }]);
  });
});
