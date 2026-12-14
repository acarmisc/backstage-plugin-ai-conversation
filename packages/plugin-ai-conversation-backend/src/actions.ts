import type { BackstageCredentials } from '@backstage/backend-plugin-api';
import type { ActionsService } from '@backstage/backend-plugin-api/alpha';

/** Caps what one tool result adds to the conversation: a broad catalog
 * query can return megabytes, which would blow the model's context. */
const MAX_TOOL_OUTPUT_CHARS = 50_000;

export interface ChatTools {
  /** OpenAI `tools` array sent to LiteLLM. */
  definitions: unknown[];
  /** Runs one tool call by its (sanitized) name; throws on failure. */
  execute: (name: string, args: unknown) => Promise<unknown>;
}

/** OpenAI function names must match ^[a-zA-Z0-9_-]{1,64}$; action ids are
 * `<pluginId>:<name>`. */
export function toToolName(actionId: string): string {
  return actionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
}

/** Serializes a tool result for the `role: tool` message, size-capped. */
export function toToolContent(output: unknown): string {
  const text = typeof output === 'string' ? output : JSON.stringify(output ?? null);
  return text.length > MAX_TOOL_OUTPUT_CHARS
    ? `${text.slice(0, MAX_TOOL_OUTPUT_CHARS)}\n[truncated]`
    : text;
}

/**
 * Exposes the Backstage Actions Registry (what the MCP actions plugin
 * serves) as chat tools, scoped to the calling user's credentials so
 * catalog permissions apply. Only read-only, non-destructive actions are
 * offered: nothing here asks the user before running a call.
 */
export async function loadActionTools(
  actions: ActionsService,
  credentials: BackstageCredentials,
): Promise<ChatTools | undefined> {
  const { actions: list } = await actions.list({ credentials });
  const safe = list.filter(a => a.attributes.readOnly && !a.attributes.destructive);
  if (safe.length === 0) return undefined;

  const byName = new Map(safe.map(a => [toToolName(a.id), a]));
  return {
    definitions: [...byName].map(([name, a]) => ({
      type: 'function',
      function: {
        name,
        description: a.description || a.title,
        parameters: a.schema.input,
      },
    })),
    execute: async (name, args) => {
      const action = byName.get(name);
      if (!action) throw new Error(`unknown tool "${name}"`);
      const { output } = await actions.invoke({
        id: action.id,
        input: (args ?? {}) as any,
        credentials,
      });
      return output;
    },
  };
}
