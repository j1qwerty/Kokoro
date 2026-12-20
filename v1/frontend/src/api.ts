/** Typed client for the Kokoro backend API. All URLs are same-origin relative paths. */

import type {
  GenerateRequest,
  Health,
  HistoryGroup,
  HistoryStats,
  Run,
  Samples,
  TokenRow,
} from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = (await res.json()) as { detail?: string };
      if (body?.detail) detail = body.detail;
    } catch {
      /* keep statusText */
    }
    throw new ApiError(detail, res.status);
  }
  return (await res.json()) as T;
}

const JSON_HEADERS = { "Content-Type": "application/json" };

export function getHealth(): Promise<Health> {
  return fetch("/api/health").then(parse<Health>);
}

export function getSamples(): Promise<Samples> {
  return fetch("/api/samples").then(parse<Samples>);
}

export function getHistoryStats(): Promise<HistoryStats> {
  return fetch("/api/history/stats").then(parse<HistoryStats>);
}

export function getHistoryGroups(
  query: string,
  voice: string,
  fileStatus: string,
  sort: string,
): Promise<{ groups: HistoryGroup[] }> {
  const params = new URLSearchParams({ query, voice, file_status: fileStatus, sort });
  return fetch(`/api/history?${params}`).then(parse<{ groups: HistoryGroup[] }>);
}

export function getGroupRuns(groupKey: string): Promise<{ runs: Run[] }> {
  return fetch(`/api/history/group/${encodeURIComponent(groupKey)}`).then(parse<{ runs: Run[] }>);
}

export function getRun(runId: number): Promise<Run> {
  return fetch(`/api/history/${runId}`).then(parse<Run>);
}

export function lookupRun(req: GenerateRequest): Promise<{ run: Run | null }> {
  return fetch("/api/history/lookup", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(req),
  }).then(parse<{ run: Run | null }>);
}

export function generate(req: GenerateRequest): Promise<Run> {
  return fetch("/api/generate", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(req),
  }).then(parse<Run>);
}

export function tokenize(text: string, language: string): Promise<{ tokens: TokenRow[]; message?: string }> {
  return fetch("/api/tokenize", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ text, language }),
  }).then(parse<{ tokens: TokenRow[]; message?: string }>);
}

export function deleteRun(runId: number, deleteFile: boolean): Promise<{ message: string }> {
  return fetch(`/api/history/${runId}?file=${deleteFile ? 1 : 0}`, { method: "DELETE" }).then(
    parse<{ message: string }>,
  );
}

export function importLegacy(): Promise<{ imported: number }> {
  return fetch("/api/history/import-legacy", { method: "POST" }).then(parse<{ imported: number }>);
}

export interface StreamHandlers {
  onChunk: (seq: number, base64Pcm: string) => void;
  onResult: (run: Run) => void;
  onError: (message: string) => void;
}

/**
 * POST /api/generate/stream and consume the newline-delimited JSON event feed.
 * Returns the raw Response so the caller can abort the fetch via its controller.
 */
export async function streamGenerate(
  req: GenerateRequest,
  signal: AbortSignal,
  handlers: StreamHandlers,
): Promise<void> {
  const res = await fetch("/api/generate/stream", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(req),
    signal,
  });
  if (!res.ok || !res.body) {
    await parse(res); // throws ApiError with detail
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) handleEvent(JSON.parse(line) as StreamEvent, handlers);
      newline = buffer.indexOf("\n");
    }
  }
  const tail = buffer.trim();
  if (tail) handleEvent(JSON.parse(tail) as StreamEvent, handlers);
}

interface StreamEvent {
  type: "chunk" | "result" | "error";
  seq?: number;
  data?: string;
  run?: Run;
  message?: string;
}

function handleEvent(event: StreamEvent, handlers: StreamHandlers): void {
  if (event.type === "chunk" && event.data !== undefined) handlers.onChunk(event.seq ?? 0, event.data);
  else if (event.type === "result" && event.run) handlers.onResult(event.run);
  else if (event.type === "error" && event.message) handlers.onError(event.message);
}
