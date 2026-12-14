import type { Response } from 'express';
import { Readable } from 'stream';
import { createUIMessageStream, pipeUIMessageStreamToResponse, UIMessageChunk } from 'ai';
import type { SearchResult, UsageInfo } from './types';
import { toToolContent, type ChatTools } from './actions';

/** Bounds how long the *connection* (and first byte) may take. Deliberately
 * not applied to the whole response: attaching a timeout signal to `fetch`
 * makes it abort the body stream too, so a single long generation (or a
 * slow-to-first-token model) would be killed mid-answer at this mark. See
 * IDLE_TIMEOUT_MS for the between-tokens guard. */
const UPSTREAM_CONNECT_TIMEOUT_MS = 30_000;

/** Bounds the gap *between* stream chunks, so a wedged upstream is still
 * detected without capping total generation length. Reset on every chunk. */
const IDLE_TIMEOUT_MS = 120_000;

/**
 * LiteLLM's OpenAI-shaped SSE `data:` payload, normalized down to the
 * fields this adapter turns into UI Message Stream Protocol chunks.
 */
export interface NormalizedLiteLLMChunk {
  delta?: string;
  searchResults?: SearchResult[];
  usage?: UsageInfo;
  error?: string;
  /** Raw OpenAI `delta.tool_calls` fragments, merged by `index`. */
  toolCalls?: Array<{
    index: number;
    id?: string;
    function?: { name?: string; arguments?: string };
  }>;
}

/** Upper bound on model round-trips per turn when tools are offered. */
const MAX_TOOL_STEPS = 5;

interface PendingToolCall {
  id: string;
  name: string;
  arguments: string;
}

/** LiteLLM reports errors in several shapes — a string, `{ message }`, or a
 * full OpenAI error envelope. `String(err)` on the object form yields the
 * useless "[object Object]", hiding the actual reason from the user. */
export function errorToString(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const e = error as Record<string, any>;
    const nested = e.error ?? e;
    if (typeof nested === 'string') return nested;
    if (nested && typeof nested === 'object' && typeof nested.message === 'string') {
      return nested.message;
    }
  }
  return 'upstream error';
}

/**
 * Parses one LiteLLM OpenAI-shaped `data:` JSON payload. Returns `null` for
 * chunks with nothing worth emitting (e.g. role-only deltas).
 */
export function parseLiteLLMChunk(raw: any): NormalizedLiteLLMChunk | null {
  if (raw && typeof raw === 'object' && 'error' in raw) {
    return { error: errorToString(raw.error) };
  }

  const chunk: NormalizedLiteLLMChunk = {};
  const delta = raw?.choices?.[0]?.delta;
  const content = delta?.content ?? delta?.reasoning_content;
  if (typeof content === 'string') chunk.delta = content;
  if (Array.isArray(delta?.tool_calls)) chunk.toolCalls = delta.tool_calls;

  if (Array.isArray(raw?.search_results)) {
    chunk.searchResults = raw.search_results.map((r: any): SearchResult => ({
      filename: r.filename ?? r.file_name ?? r.title ?? r.source ?? r.name ?? '',
      score: typeof r.score === 'number' ? r.score : 0,
      text: r.text ?? r.snippet ?? r.content ?? '',
    }));
  }

  if (raw?.usage && typeof raw.usage === 'object') {
    chunk.usage = {
      prompt_tokens: raw.usage.prompt_tokens ?? 0,
      completion_tokens: raw.usage.completion_tokens ?? 0,
      total_tokens: raw.usage.total_tokens ?? 0,
    };
  }

  const hasContent = chunk.delta || chunk.searchResults || chunk.usage || chunk.toolCalls;
  return hasContent ? chunk : null;
}

export interface UIMessageStreamState {
  textId: string;
  textStarted: boolean;
}

/**
 * Turns one normalized LiteLLM chunk into the AI SDK `UIMessageChunk`(s) it
 * maps to, given running stream state (whether the text part has been
 * opened yet). Pure and independently unit-testable. Mutates `state` to
 * track whether `text-start` has already been emitted.
 */
export function toUIMessageChunks(
  chunk: NormalizedLiteLLMChunk,
  state: UIMessageStreamState,
): UIMessageChunk[] {
  const out: UIMessageChunk[] = [];

  if (chunk.error) {
    out.push({ type: 'error', errorText: chunk.error });
    return out;
  }

  if (chunk.delta) {
    if (!state.textStarted) {
      out.push({ type: 'text-start', id: state.textId });
      state.textStarted = true;
    }
    out.push({ type: 'text-delta', id: state.textId, delta: chunk.delta });
  }

  if (chunk.searchResults) {
    out.push({
      type: 'data-citations',
      data: chunk.searchResults,
    } as UIMessageChunk);
  }

  if (chunk.usage) {
    out.push({
      type: 'data-usage',
      data: chunk.usage,
    } as UIMessageChunk);
  }

  return out;
}

export interface ProxyUIMessageStreamOptions {
  upstreamUrl: string;
  upstreamBody: unknown;
  userKey: string;
  res: Response;
  logger: any;
  /** UIMessageChunks written right after `start`, before the upstream is
   * contacted — e.g. this turn's retrieval results as `data-citations`. */
  prelude?: UIMessageChunk[];
  /** Injectable for tests; defaults to UPSTREAM_CONNECT_TIMEOUT_MS. */
  connectTimeoutMs?: number;
  /** Injectable for tests; defaults to IDLE_TIMEOUT_MS. */
  idleTimeoutMs?: number;
  /** Tools offered to the model. When the model calls them, they run here
   * and the conversation is re-sent, up to MAX_TOOL_STEPS round-trips. */
  tools?: ChatTools;
}

/**
 * Fetches LiteLLM's OpenAI-shaped SSE stream and re-emits it to the client
 * as an AI SDK UI Message Stream Protocol response. The sole streaming path
 * — the pre-migration raw-SSE `/chat/stream` passthrough was removed once
 * the frontend moved fully onto `@ai-sdk/react`.
 */
export async function proxyUIMessageStream(opts: ProxyUIMessageStreamOptions): Promise<void> {
  const {
    upstreamUrl,
    upstreamBody,
    userKey,
    res,
    logger,
    prelude,
    connectTimeoutMs = UPSTREAM_CONNECT_TIMEOUT_MS,
    idleTimeoutMs = IDLE_TIMEOUT_MS,
    tools,
  } = opts;
  const controller = new AbortController();
  res.on('close', () => controller.abort());

  const stream = createUIMessageStream({
    onError: error => {
      logger.error('ui-message-stream error', error);
      return error instanceof Error ? error.message : 'stream error';
    },
    execute: async ({ writer }) => {
      writer.write({ type: 'start' });
      for (const chunk of prelude ?? []) {
        writer.write(chunk);
      }

      const body = upstreamBody as Record<string, any>;
      const messages: unknown[] = [...(body.messages ?? [])];
      const steps = tools ? MAX_TOOL_STEPS : 1;
      for (let step = 0; step < steps; step++) {
        // Last round goes without tools so the model has to answer in text.
        const withTools = tools && step < steps - 1;
        const result = await streamStep(
          writer,
          {
            ...body,
            messages,
            ...(withTools ? { tools: tools.definitions } : {}),
          },
          `msg-${step}`,
        );
        if (!result) return; // client gone: writing would throw
        if (result.toolCalls.length === 0 || !tools) break;

        messages.push({
          role: 'assistant',
          content: result.text || null,
          tool_calls: result.toolCalls.map(c => ({
            id: c.id,
            type: 'function',
            function: { name: c.name, arguments: c.arguments },
          })),
        });
        for (const call of result.toolCalls) {
          let content: string;
          try {
            const input = JSON.parse(call.arguments || '{}');
            writer.write({
              type: 'tool-input-available',
              toolCallId: call.id,
              toolName: call.name,
              input,
            });
            const output = await tools.execute(call.name, input);
            writer.write({
              type: 'tool-output-available',
              toolCallId: call.id,
              output,
            });
            content = toToolContent(output);
          } catch (err: any) {
            const errorText = err?.message || 'tool call failed';
            writer.write({
              type: 'tool-output-error',
              toolCallId: call.id,
              errorText,
            });
            content = `Error: ${errorText}`;
          }
          messages.push({ role: 'tool', tool_call_id: call.id, content });
        }
        if (controller.signal.aborted) return;
      }
      writer.write({ type: 'finish' });
    },
  });

  /** One upstream round-trip. Returns null when the client went away;
   * otherwise the step's text and any tool calls the model asked for
   * (none after an error, which is already written to the stream). */
  async function streamStep(
    writer: { write: (chunk: UIMessageChunk) => void },
    stepBody: unknown,
    textId: string,
  ): Promise<{ text: string; toolCalls: PendingToolCall[] } | null> {
    const state: UIMessageStreamState = { textId, textStarted: false };
    let text = '';
    const toolCalls: PendingToolCall[] = [];

    // A manual, cancellable timer rather than AbortSignal.timeout(): the
    // latter can't be cleared, so it would abort the (now open) response
    // body 30s in, reintroducing the very cap this change removes.
    const connectController = new AbortController();
    let connectTimedOut = false;
    const connectTimer = setTimeout(() => {
      connectTimedOut = true;
      connectController.abort();
    }, connectTimeoutMs);

    let upstream: globalThis.Response;
    try {
      upstream = await fetch(upstreamUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userKey}`,
          Accept: 'text/event-stream',
        },
        body: JSON.stringify(stepBody),
        signal: AbortSignal.any([controller.signal, connectController.signal]),
      });
    } catch (err: any) {
      // Client went away — nothing to report, and writing would throw.
      if (err.name === 'AbortError' && !connectTimedOut) return null;
      const message = connectTimedOut
        ? 'upstream request timed out'
        : err.message || 'upstream fetch failed';
      writer.write({ type: 'error', errorText: message });
      return { text: '', toolCalls: [] };
    } finally {
      // Headers are in (or the fetch failed) — the body read is governed
      // by the idle timer from here on.
      clearTimeout(connectTimer);
    }

    if (!upstream.ok || !upstream.body) {
      const errText = await upstream.text().catch(() => '');
      writer.write({
        type: 'error',
        errorText: `upstream ${upstream.status}: ${errText || upstream.statusText}`,
      });
      return { text: '', toolCalls: [] };
    }

    const nodeStream = Readable.fromWeb(upstream.body as any);
    const decoder = new TextDecoder();
    let buffer = '';
    // One idle timer for the whole read loop, reset after every chunk.
    // Aborting it ends the loop via the same AbortError path below; the
    // flag distinguishes "upstream went quiet" from "client disconnected".
    let idleTimedOut = false;
    let failed = false;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        idleTimedOut = true;
        nodeStream.destroy(new Error('upstream stream idle'));
      }, idleTimeoutMs);
    };

    try {
      resetIdleTimer();
      for await (const chunkBuf of nodeStream) {
        resetIdleTimer();
        buffer += decoder.decode(chunkBuf as Buffer, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === '[DONE]') continue;

          let raw: any;
          try {
            raw = JSON.parse(payload);
          } catch {
            continue; // partial JSON — skip, next chunk reassembles
          }

          const normalized = parseLiteLLMChunk(raw);
          if (!normalized) continue;
          if (normalized.delta) text += normalized.delta;
          for (const tc of normalized.toolCalls ?? []) {
            const call = (toolCalls[tc.index ?? 0] ??= {
              id: '',
              name: '',
              arguments: '',
            });
            if (tc.id) call.id = tc.id;
            if (tc.function?.name) call.name += tc.function.name;
            if (tc.function?.arguments) call.arguments += tc.function.arguments;
          }
          for (const uiChunk of toUIMessageChunks(normalized, state)) {
            writer.write(uiChunk);
          }
        }
      }
    } catch (err: any) {
      if (idleTimedOut) {
        writer.write({ type: 'error', errorText: 'upstream stream timed out' });
      } else if (err.name !== 'AbortError') {
        writer.write({
          type: 'error',
          errorText: err.message || 'stream read failed',
        });
      }
      failed = true;
    } finally {
      if (idleTimer) clearTimeout(idleTimer);
    }

    if (state.textStarted) {
      writer.write({ type: 'text-end', id: state.textId });
    }
    if (failed) return { text, toolCalls: [] };
    // Sparse `index` values would leave holes; some providers omit ids.
    return {
      text,
      toolCalls: toolCalls
        .filter(Boolean)
        .map((c, i) => ({ ...c, id: c.id || `call_${textId}_${i}` })),
    };
  }

  await pipeUIMessageStreamToResponse({ response: res, stream });
}
