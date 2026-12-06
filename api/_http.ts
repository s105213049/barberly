import type { IncomingMessage, ServerResponse } from "node:http";

// Minimal shapes of the helpers Vercel's Node runtime adds to req/res (avoids the @vercel/node dep).
export type ApiRequest = IncomingMessage & {
  body?: unknown;
  query?: Record<string, string | string[]>;
};
export type ApiResponse = ServerResponse & {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => ApiResponse;
};
