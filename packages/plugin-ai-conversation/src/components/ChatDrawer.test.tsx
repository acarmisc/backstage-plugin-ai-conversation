import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ChatDrawer } from './ChatDrawer';

const mockUseChatSession = jest.fn();
jest.mock('./ChatSession', () => ({
  useChatSession: () => mockUseChatSession(),
}));
jest.mock('../hooks/useStickToBottom', () => ({ useStickToBottom: jest.fn() }));
jest.mock('./ChatComposer', () => ({ ChatComposer: () => <div>Composer</div> }));
jest.mock('./MessageList', () => ({ MessageList: () => <div>Messages</div> }));
jest.mock('./StreamingAvatar', () => ({ StreamingAvatar: () => <div>Avatar</div> }));
jest.mock('./TeamPicker', () => ({ TeamPicker: () => <div>Team picker</div> }));

function makeSession() {
  const chat = {
    activeThread: null,
    threads: [
      { id: 't1', title: 'First conversation', updatedAt: 1 },
      { id: 't2', title: 'Second conversation', updatedAt: 2 },
    ],
    citations: [],
    streamingMessageIds: new Set<string>(),
    error: null,
    isStreaming: false,
    compareUnavailable: false,
    newThread: jest.fn(),
    selectThread: jest.fn(),
    clearError: jest.fn(),
    stopGeneration: jest.fn(),
    submitFeedback: jest.fn(),
    regenerateFrom: jest.fn(),
    editAndResend: jest.fn(),
    keySpend: null,
  };
  return {
    chat,
    config: {
      defaultModel: null,
      defaultVectorStoreIds: null,
      maxRequestBudget: null,
      excludedModels: null,
      persistence: { enabled: false, ttlDays: 30 },
      teamRequired: false,
    },
    configError: null,
    customSystemPrompt: '',
    effectiveTeamId: '',
    focusId: '',
    handleAttachFiles: jest.fn(),
    handleKeyDown: jest.fn(),
    handleSend: jest.fn(),
    handleShowSources: jest.fn(),
    handleSkillChange: jest.fn(),
    handleTeamChange: jest.fn(),
    input: '',
    isStreaming: false,
    keyError: null,
    messages: [],
    model: '',
    reasoningEffort: '',
    selectedTeam: undefined,
    setConfigError: jest.fn(),
    setCustomSystemPrompt: jest.fn(),
    setFocusId: jest.fn(),
    setInput: jest.fn(),
    setKeyError: jest.fn(),
    setModel: jest.fn(),
    setReasoningEffort: jest.fn(),
    setToneId: jest.fn(),
    setVectorStoreIds: jest.fn(),
    setVerbosityId: jest.fn(),
    setWebSearch: jest.fn(),
    skillId: '',
    skills: [],
    staged: {
      files: [],
      error: null,
      remove: jest.fn(),
      dismissError: jest.fn(),
      add: jest.fn(),
    },
    teams: [],
    teamsError: null,
    teamsLoading: false,
    toneId: '',
    traits: { tones: [], focuses: [], verbosities: [] },
    traitsLoading: false,
    urlContext: {
      preview: null,
      loading: false,
      error: null,
      dismiss: jest.fn(),
    },
    verbosityId: '',
    vectorStoreIds: [],
    webSearch: false,
  };
}

function renderDrawer(initialPath = '/catalog') {
  return render(
    <MemoryRouter
      initialEntries={[initialPath]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <ChatDrawer>
        <Routes>
          <Route path="/catalog" element={<div>Catalog page</div>} />
          <Route path="/ai-conversation" element={<div>Full chat page</div>} />
        </Routes>
      </ChatDrawer>
    </MemoryRouter>,
  );
}

describe('ChatDrawer', () => {
  beforeEach(() => {
    mockUseChatSession.mockReturnValue(makeSession());
  });

  it('opens a non-modal drawer and creates a new conversation', async () => {
    const session = makeSession();
    mockUseChatSession.mockReturnValue(session);
    renderDrawer();

    fireEvent.click(screen.getByRole('button', { name: 'Open AI chat' }));
    expect(screen.getByRole('dialog', { name: 'AI conversation' })).toBeTruthy();
    expect(screen.getByText('Catalog page')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));
    expect(session.chat.newThread).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close AI chat' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'AI conversation', hidden: true })).toBeNull();
    });
  });

  it('resumes a thread from history', () => {
    const session = makeSession();
    mockUseChatSession.mockReturnValue(session);
    renderDrawer();

    fireEvent.click(screen.getByRole('button', { name: 'Open AI chat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Conversation history' }));
    fireEvent.click(screen.getByText('Second conversation'));

    expect(session.chat.selectThread).toHaveBeenCalledWith('t2');
  });

  it('opens the full page with the same provider session', () => {
    renderDrawer();

    fireEvent.click(screen.getByRole('button', { name: 'Open AI chat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open AI chat full page' }));

    expect(screen.getByText('Full chat page')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open AI chat' })).toBeNull();
  });

  it('toggles with Ctrl+/', () => {
    renderDrawer();
    fireEvent.keyDown(window, { key: '/', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'AI conversation' })).toBeTruthy();
  });
});
