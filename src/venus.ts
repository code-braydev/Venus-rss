import { FeedError } from "./errors.js";
import type { CustomFetcher } from "./types.js";

/**
 * Minimal shape of a Venus client (`venus` or `createClient()`), duck-typed so
 * `@braydev/venus` is not a dependency of this package.
 */
export interface VenusLikeClient {
  get(
    url: string,
    config?: {
      headers?: Record<string, string>;
      signal?: AbortSignal;
      responseType?: "text";
    },
  ): Promise<{ ok: boolean; status?: number; data?: unknown; error?: unknown; errorCode?: string | null }>;
}

/**
 * Adapts a Venus client into a `fetcher` for `getRss` / `discover`.
 *
 * ```ts
 * import { venus } from "@braydev/venus";
 * const feed = await getRss(url, { fetcher: venusFetcher(venus) });
 * ```
 */
export function venusFetcher(client: VenusLikeClient): CustomFetcher {
  return async (url, init) => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, key) => {
      headers[key] = value;
    });

    const res = await client.get(url, {
      headers,
      signal: init?.signal ?? undefined,
      responseType: "text",
    });

    // Venus never throws: rethrow failures that are not HTTP responses.
    const code = res.errorCode === "TIMEOUT" || res.errorCode === "ABORTED" ? res.errorCode : undefined;
    if (!res.ok && (code || !res.status)) {
      throw new FeedError(
        code ?? "NETWORK_ERROR",
        typeof res.error === "string" ? res.error : `Venus request to "${url}" failed.`,
        { url, cause: res.error },
      );
    }

    const data = typeof res.data === "string" ? res.data : "";
    return {
      ok: res.ok,
      status: res.status ?? 0,
      data,
      text: async () => data,
    };
  };
}
