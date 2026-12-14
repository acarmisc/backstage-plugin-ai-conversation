import { loadActionTools, toToolContent, toToolName } from './actions';

const action = (id: string, readOnly: boolean, destructive = false) => ({
  id,
  pluginId: 'catalog',
  name: id,
  title: id,
  description: `does ${id}`,
  schema: { input: { type: 'object' }, output: {} },
  attributes: { readOnly, destructive, idempotent: true },
});

describe('actions', () => {
  it('maps action ids to valid OpenAI function names', () => {
    expect(toToolName('catalog:get-catalog-entity')).toBe('catalog_get-catalog-entity');
  });

  it('caps oversized tool output', () => {
    expect(toToolContent('x'.repeat(60_000))).toMatch(/\[truncated\]$/);
  });

  it('offers only read-only, non-destructive actions and invokes them as the user', async () => {
    const credentials = { principal: { type: 'user' } } as any;
    const service = {
      list: jest.fn(async () => ({
        actions: [
          action('catalog:read', true),
          action('scaffolder:run', false),
          action('x:wipe', true, true),
        ],
      })),
      invoke: jest.fn(async () => ({ output: { ok: true } })),
    };

    const tools = (await loadActionTools(service as any, credentials))!;

    expect(tools.definitions).toEqual([
      {
        type: 'function',
        function: {
          name: 'catalog_read',
          description: 'does catalog:read',
          parameters: { type: 'object' },
        },
      },
    ]);
    await expect(tools.execute('catalog_read', { a: 1 })).resolves.toEqual({ ok: true });
    expect(service.invoke).toHaveBeenCalledWith({
      id: 'catalog:read',
      input: { a: 1 },
      credentials,
    });
    await expect(tools.execute('scaffolder_run', {})).rejects.toThrow('unknown tool');
  });
});
