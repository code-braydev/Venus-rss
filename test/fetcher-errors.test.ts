import { afterEach, describe, expect, it, vi } from "vitest";
import { FeedError, getMultipleRss, getRss, type CustomFetcher } from "../src/index.js";

const rss = (title = "T", date?: string) =>
  `<rss><channel><title>${title}</title><link>https://x.test</link>
    <item><title>${title} item</title>${date ? `<pubDate>${date}</pubDate>` : ""}</item></channel></rss>`;

const okFetcher =
  (body: string): CustomFetcher =>
  async () =>
    new Response(body, { status: 200 });

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(FeedError);
    return err as FeedError;
  }
  throw new Error("expected promise to reject");
}

describe("getRss error handling", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("throws HTTP_ERROR with status and url", async () => {
    const err = await codeOf(
      getRss("https://x.test/feed", {
        fetcher: async () => new Response("no", { status: 503 }),
      }),
    );
    expect(err.code).toBe("HTTP_ERROR");
    expect(err.status).toBe(503);
    expect(err.url).toBe("https://x.test/feed");
  });

  it("throws NETWORK_ERROR when the fetcher rejects", async () => {
    const err = await codeOf(
      getRss("https://x.test/feed", {
        fetcher: async () => {
          throw new TypeError("connection refused");
        },
      }),
    );
    expect(err.code).toBe("NETWORK_ERROR");
    expect(err.message).toContain("connection refused");
    expect(err.cause).toBeInstanceOf(TypeError);
  });

  it("wraps non-Error rejections", async () => {
    const err = await codeOf(
      getRss("https://x.test/feed", {
        fetcher: async () => Promise.reject("boom"),
      }),
    );
    expect(err.code).toBe("NETWORK_ERROR");
    expect(err.message).toContain("boom");
  });

  it("throws NETWORK_ERROR when no fetch exists", async () => {
    vi.stubGlobal("fetch", undefined);
    try {
      expect((await codeOf(getRss("https://x.test/feed"))).code).toBe("NETWORK_ERROR");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("throws EMPTY_BODY for blank or unreadable bodies", async () => {
    expect((await codeOf(getRss("https://x.test", { fetcher: okFetcher("  ") }))).code).toBe("EMPTY_BODY");
    expect(
      (
        await codeOf(
          getRss("https://x.test", {
            fetcher: async () => ({ ok: true, status: 200 }) as never,
          }),
        )
      ).code,
    ).toBe("EMPTY_BODY");
  });

  it("reads `data` when the response has no text()", async () => {
    const feed = await getRss("https://x.test", {
      fetcher: async () => ({ ok: true, status: 200, data: rss("From data") }) as never,
    });
    expect(feed.title).toBe("From data");
  });

  it("applies the default 15s timeout and throws TIMEOUT", async () => {
    vi.useFakeTimers();
    const hanging: CustomFetcher = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      });

    const pending = codeOf(getRss("https://x.test", { fetcher: hanging }));
    await vi.advanceTimersByTimeAsync(14_999);
    let settled = false;
    pending.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(2);
    const err = await pending;
    expect(err.code).toBe("TIMEOUT");
    expect(err.message).toContain("15000ms");
  });

  it("honors a custom timeout and allows disabling it with 0", async () => {
    vi.useFakeTimers();
    const hanging: CustomFetcher = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      });

    const pending = codeOf(getRss("https://x.test", { fetcher: hanging, timeout: 50 }));
    await vi.advanceTimersByTimeAsync(60);
    expect((await pending).code).toBe("TIMEOUT");

    const slow: CustomFetcher = () =>
      new Promise((resolve) => setTimeout(() => resolve(new Response(rss("late"))), 60_000));
    const noTimeout = getRss("https://x.test", { fetcher: slow, timeout: 0 });
    await vi.advanceTimersByTimeAsync(60_001);
    expect((await noTimeout).title).toBe("late");
  });

  it("throws ABORTED immediately for an already-aborted signal", async () => {
    const fetcher = vi.fn(okFetcher(rss()));
    const err = await codeOf(
      getRss("https://x.test", { fetcher, signal: AbortSignal.abort() }),
    );
    expect(err.code).toBe("ABORTED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("throws ABORTED when the signal fires mid-request", async () => {
    const controller = new AbortController();
    const hanging: CustomFetcher = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      });
    const pending = codeOf(getRss("https://x.test", { fetcher: hanging, signal: controller.signal }));
    controller.abort(new Error("user cancelled"));
    expect((await pending).code).toBe("ABORTED");
  });

  it("removes its abort listener from the caller's signal when done", async () => {
    const controller = new AbortController();
    const add = vi.spyOn(controller.signal, "addEventListener");
    const remove = vi.spyOn(controller.signal, "removeEventListener");
    await getRss("https://x.test", { fetcher: okFetcher(rss()), signal: controller.signal });
    expect(add).toHaveBeenCalledWith("abort", expect.any(Function), { once: true });
    expect(remove).toHaveBeenCalledWith("abort", add.mock.calls[0][1]);
  });

  it("sets the default Accept header, keeps a custom one, and defaults feedUrl", async () => {
    const fetcher = vi.fn(okFetcher(rss()));
    const feed = await getRss("https://x.test/feed.xml", { fetcher });
    expect(new Headers(fetcher.mock.calls[0][1]?.headers).get("accept")).toContain("application/rss+xml");
    expect(feed.feedUrl).toBe("https://x.test/feed.xml");

    const custom = vi.fn(okFetcher(rss()));
    await getRss("https://x.test", { fetcher: custom, headers: { Accept: "text/xml" } });
    expect(new Headers(custom.mock.calls[0][1]?.headers).get("accept")).toBe("text/xml");
  });

  it("propagates parse errors as FeedError", async () => {
    const err = await codeOf(getRss("https://x.test", { fetcher: okFetcher("plain text") }));
    expect(err.code).toBe("UNSUPPORTED_FORMAT");
  });
});

describe("getMultipleRss", () => {
  it("collects per-URL errors without failing the batch", async () => {
    const fetcher: CustomFetcher = async (url) =>
      url.includes("bad") ? new Response("x", { status: 500 }) : new Response(rss(url));

    const res = await getMultipleRss(["https://a.test", "https://bad.test", "https://c.test"], { fetcher });
    expect(res.feeds).toHaveLength(2);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0].url).toBe("https://bad.test");
    expect((res.errors[0].error as FeedError).code).toBe("HTTP_ERROR");
    expect(res.results.map((r) => r.ok)).toEqual([true, false, true]);
    expect(res.items).toBeUndefined();
  });

  it("merges newest-first with undated items last, in stable order", async () => {
    const bodies: Record<string, string> = {
      "https://a.test": rss("A", "Mon, 01 Jan 2024 00:00:00 GMT"),
      "https://b.test": rss("B"),
      "https://c.test": rss("C", "Mon, 01 Jan 2025 00:00:00 GMT"),
      "https://d.test": rss("D"),
      "https://e.test": rss("E", "Mon, 01 Jan 2025 00:00:00 GMT"),
    };
    const fetcher: CustomFetcher = async (url) => new Response(bodies[url]);

    const res = await getMultipleRss(Object.keys(bodies), { fetcher, merge: true });
    expect(res.items?.map((i) => i.title)).toEqual([
      "C item",
      "E item",
      "A item",
      "B item",
      "D item",
    ]);
  });

  it("respects the concurrency limit", async () => {
    let inFlight = 0;
    let peak = 0;
    const fetcher: CustomFetcher = async () => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      return new Response(rss());
    };

    const urls = Array.from({ length: 10 }, (_, i) => `https://f${i}.test`);
    const res = await getMultipleRss(urls, { fetcher, concurrency: 3 });
    expect(res.feeds).toHaveLength(10);
    expect(peak).toBe(3);
  });

  it("defaults concurrency to 5 and handles an empty list", async () => {
    expect((await getMultipleRss([])).results).toEqual([]);

    let inFlight = 0;
    let peak = 0;
    const fetcher: CustomFetcher = async () => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      return new Response(rss());
    };
    await getMultipleRss(Array.from({ length: 12 }, (_, i) => `https://g${i}.test`), { fetcher });
    expect(peak).toBe(5);
  });

  it("is reachable through getRss(array)", async () => {
    const res = await getRss(["https://a.test"], { fetcher: okFetcher(rss("Arr")) });
    expect(res.feeds[0].title).toBe("Arr");
  });
});
