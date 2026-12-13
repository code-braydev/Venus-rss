/**
 * Stable error codes thrown by @braydev/venus-rss.
 */
export type FeedErrorCode =
  | "HTTP_ERROR"
  | "TIMEOUT"
  | "ABORTED"
  | "NETWORK_ERROR"
  | "PARSE_ERROR"
  | "UNSUPPORTED_FORMAT"
  | "EMPTY_BODY";

export interface FeedErrorOptions {
  url?: string;
  status?: number;
  cause?: unknown;
}

/**
 * Typed error thrown by every @braydev/venus-rss operation.
 */
export class FeedError extends Error {
  readonly code: FeedErrorCode;
  readonly url?: string;
  readonly status?: number;

  constructor(code: FeedErrorCode, message: string, options: FeedErrorOptions = {}) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "FeedError";
    this.code = code;
    this.url = options.url;
    this.status = options.status;
  }
}
