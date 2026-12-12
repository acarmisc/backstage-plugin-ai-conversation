import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { identityApiRef, useApi } from '@backstage/core-plugin-api';
import { liteLlmApiRef } from '@acarmisc/backstage-plugin-litellm';
import { aiConversationApiRef } from '../api';
import { useThreads } from '../hooks/useThreads';
import { ChatSessionProvider, useChatSession } from './ChatSession';

jest.mock('@backstage/core-plugin-api', () => ({
  ...jest.requireActual('@backstage/core-plugin-api'),
  useApi: jest.fn(),
}));
jest.mock('@acarmisc/backstage-plugin-litellm', () => ({ liteLlmApiRef: {} }));
jest.mock('../hooks/useThreads', () => ({ useThreads: jest.fn() }));

const mockUseApi = useApi as jest.MockedFunction<typeof useApi>;
const mockUseThreads = useThreads as jest.MockedFunction<typeof useThreads>;

function SessionLabel() {
  return <div>{useChatSession().chat.activeThread?.title}</div>;
}

describe('ChatSessionProvider', () => {
  it('reuses the parent engine instead of creating a second useChat instance', async () => {
    mockUseApi.mockImplementation(ref => {
      if (ref === identityApiRef) {
        return { getCredentials: jest.fn().mockResolvedValue({}) } as any;
      }
      if (ref === liteLlmApiRef) {
        return {
          getTeams: jest.fn().mockResolvedValue([]),
          listModels: jest.fn().mockResolvedValue([]),
        } as any;
      }
      if (ref === aiConversationApiRef) {
        return {
          getChatConfig: jest.fn().mockResolvedValue({
            persistence: { enabled: false, ttlDays: 30 },
            teamRequired: false,
          }),
          getChatTraits: jest.fn().mockResolvedValue({ tones: [], focuses: [], verbosities: [] }),
          listSkills: jest.fn().mockResolvedValue([]),
        } as any;
      }
      throw new Error('Unexpected API');
    });
    mockUseThreads.mockReturnValue({
      activeThread: { id: 'shared', title: 'Shared conversation' },
      threads: [],
      isStreaming: false,
      streamingMessageIds: new Set(),
      citations: [],
      newThread: jest.fn(),
      setCompareMode: jest.fn(),
      stopGeneration: jest.fn(),
    } as any);

    render(
      <ChatSessionProvider>
        <ChatSessionProvider>
          <SessionLabel />
          <SessionLabel />
        </ChatSessionProvider>
      </ChatSessionProvider>,
    );
    await waitFor(() => expect(mockUseThreads.mock.calls.length).toBeGreaterThan(1));

    expect(screen.getAllByText('Shared conversation')).toHaveLength(2);
    const keyChangeCallbacks = new Set(
      mockUseThreads.mock.calls.map(([options]) => options.onKeyChange),
    );
    expect(keyChangeCallbacks.size).toBe(1);
  });
});
