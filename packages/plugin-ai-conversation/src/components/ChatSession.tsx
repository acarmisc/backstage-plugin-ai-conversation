import React, {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useApi, identityApiRef } from '@backstage/core-plugin-api';
import { liteLlmApiRef } from '@acarmisc/backstage-plugin-litellm';
import type { ModelInfo } from '@acarmisc/backstage-plugin-litellm';
import type { FileUIPart } from 'ai';

import { aiConversationApiRef } from '../api';
import { useThreads } from '../hooks/useThreads';
import { useResizablePanel } from '../hooks/useResizablePanel';
import { useUrlContext, URL_TOKEN_RE } from '../hooks/useUrlContext';
import { useStagedFiles } from '../hooks/useStagedFiles';
import { useStickToBottom } from '../hooks/useStickToBottom';
import { citationsFromLastAssistant } from '../utils/citations';
import { injectDesignSystemAssets } from '../theme';
import { filterModels } from './modelFilter';
import type {
  ChatConfig,
  ChatTeamInfo,
  ChatTraits,
  ReasoningEffort,
  Skill,
} from '../types';

const RIGHT_RAIL_WIDTH = 300;
const RIGHT_RAIL_MIN_WIDTH = 240;
const RIGHT_RAIL_MAX_WIDTH = 640;
const KEY_REMINT_SKEW_MS = 60_000;

const EMPTY_CONFIG: ChatConfig = {
  defaultModel: null,
  defaultVectorStoreIds: null,
  maxRequestBudget: null,
  excludedModels: null,
  persistence: { enabled: false, ttlDays: 30 },
  teamRequired: true,
};

const EMPTY_TRAITS: ChatTraits = { tones: [], focuses: [], verbosities: [] };

function useChatSessionState() {
  const chatApi = useApi(aiConversationApiRef);
  const liteLlmApi = useApi(liteLlmApiRef);
  const identityApi = useApi(identityApiRef);

  const [userId, setUserId] = useState('default');
  const [config, setConfig] = useState<ChatConfig>(EMPTY_CONFIG);
  const [configError, setConfigError] = useState<string | null>(null);
  const [teamsError, setTeamsError] = useState<string | null>(null);

  const [model, setModel] = useState('');
  const [vectorStoreIds, setVectorStoreIds] = useState<string[]>([]);
  const [webSearch, setWebSearch] = useState(false);
  const [customSystemPrompt, setCustomSystemPrompt] = useState('');
  const [toneId, setToneId] = useState('');
  const [focusId, setFocusId] = useState('');
  const [verbosityId, setVerbosityId] = useState('');
  const [reasoningEffort, setReasoningEffort] = useState<ReasoningEffort | ''>('');
  const [keyVal, setKeyVal] = useState<{ alias: string; token: string; expiresAt?: number }>({
    alias: '',
    token: '',
  });
  const [skillId, setSkillId] = useState('');
  const [skills, setSkills] = useState<Skill[]>([]);
  const [teams, setTeams] = useState<ChatTeamInfo[]>([]);
  const [teamsLoading, setTeamsLoading] = useState(true);
  const [teamId, setTeamId] = useState('');
  const [keyError, setKeyError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rightPanelCollapsed, setRightPanelCollapsed] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [traits, setTraits] = useState<ChatTraits>(EMPTY_TRAITS);
  const [traitsLoading, setTraitsLoading] = useState(true);
  const [contextTab, setContextTab] = useState<'sources' | 'usage'>('sources');
  const [compareAnchor, setCompareAnchor] = useState<HTMLElement | null>(null);
  const [compareModels, setCompareModels] = useState<ModelInfo[]>([]);
  // Compare mode is a per-conversation setting: with no conversation open,
  // one is created first and the choice applied once it exists.
  const pendingCompareRef = useRef<string[] | null>(null);

  const rightPanel = useResizablePanel({
    storageKey: 'ai-conversation.rightPanelWidth',
    defaultWidth: RIGHT_RAIL_WIDTH,
    minWidth: RIGHT_RAIL_MIN_WIDTH,
    maxWidth: RIGHT_RAIL_MAX_WIDTH,
    side: 'left',
  });

  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [rootTop, setRootTop] = useState(0);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pendingSendRef = useRef<{
    text: string;
    attachedUrl?: { url: string; title: string };
    files?: FileUIPart[];
  } | null>(null);

  const staged = useStagedFiles();
  const urlContext = useUrlContext(chatApi, input);

  useEffect(() => {
    injectDesignSystemAssets();
    chatApi
      .getChatConfig()
      .then(setConfig)
      .catch(err => setConfigError(err.message ?? 'Failed to reach the chat backend'));

    chatApi
      .getChatTraits()
      .then(setTraits)
      .catch(() => {})
      .finally(() => setTraitsLoading(false));

    chatApi.listSkills().then(setSkills).catch(() => {});

    liteLlmApi
      .getTeams()
      .then(setTeams)
      .catch(err => setTeamsError(err.message ?? 'Failed to load teams'))
      .finally(() => setTeamsLoading(false));

    identityApi
      .getCredentials()
      .then(c => setUserId(c.token ? 'oidc' : 'default'))
      .catch(() => {});
  }, [chatApi, identityApi, liteLlmApi]);

  const chat = useThreads({
    userId,
    model,
    vectorStoreIds,
    customSystemPrompt,
    toneId,
    focusId,
    verbosityId,
    reasoningEffort,
    keyAlias: keyVal.alias,
    keyToken: keyVal.token,
    keyExpiresAt: keyVal.expiresAt,
    skillId,
    teamId: teamId || (teams.length === 1 ? teams[0].team_id : ''),
    topK: 5,
    webSearch,
    persistenceEnabled: config.persistence.enabled,
    maxRequestBudget: config.maxRequestBudget,
    onKeyChange: setKeyVal,
  });

  const effectiveTeamId = teamId || (teams.length === 1 ? teams[0].team_id : '');
  const selectedTeam = useMemo(
    () => teams.find(t => t.team_id === effectiveTeamId),
    [teams, effectiveTeamId],
  );

  const activeThreadId = chat.activeThread?.id ?? null;
  useEffect(() => {
    if (!chat.activeThread) return;
    setModel(chat.activeThread.model);
    setVectorStoreIds(chat.activeThread.vectorStoreIds);
    setCustomSystemPrompt(chat.activeThread.customSystemPrompt ?? '');
    setToneId(chat.activeThread.toneId ?? '');
    setFocusId(chat.activeThread.focusId ?? '');
    setVerbosityId(chat.activeThread.verbosityId ?? '');
    setReasoningEffort(chat.activeThread.reasoningEffort ?? '');
    setKeyVal({
      alias: chat.activeThread.keyAlias,
      token: chat.activeThread.keyToken,
      expiresAt: chat.activeThread.keyExpiresAt,
    });
    setSkillId(chat.activeThread.skillId ?? '');
    setTeamId(chat.activeThread.teamId ?? '');
    setWebSearch(!!chat.activeThread.webSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeThreadId]);

  useEffect(() => {
    if (!compareAnchor || compareModels.length) return;
    liteLlmApi
      .listModels()
      .then(all => setCompareModels(filterModels(all, m => m.model_name, config.excludedModels)))
      .catch(() => {});
  }, [compareAnchor, compareModels.length, liteLlmApi, config.excludedModels]);

  useEffect(() => {
    if (!pendingCompareRef.current || !activeThreadId) return;
    const models = pendingCompareRef.current;
    pendingCompareRef.current = null;
    chat.setCompareMode(true, models);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeThreadId]);

  const handleEnableCompare = (models: string[]) => {
    setCompareAnchor(null);
    if (chat.activeThread) {
      chat.setCompareMode(true, models);
    } else {
      pendingCompareRef.current = models;
      chat.newThread();
    }
  };

  useEffect(() => {
    if (!pendingSendRef.current || !activeThreadId || !keyVal.token) return;
    const pending = pendingSendRef.current;
    pendingSendRef.current = null;
    chat.sendMessage(pending.text, pending.attachedUrl, undefined, pending.files);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeThreadId, keyVal.token]);

  const messages = useMemo(
    () => chat.activeThread?.messages ?? [],
    [chat.activeThread],
  );
  const isStreaming = chat.isStreaming;
  const { isAtBottom, scrollToBottom } = useStickToBottom(messagesScrollRef, [messages, isStreaming]);

  useLayoutEffect(() => {
    if (!messagesScrollRef.current) return;
    if (messages.length === 0) {
      messagesScrollRef.current.scrollTop = 0;
    }
  }, [messages.length]);

  useLayoutEffect(() => {
    const measureAndAdjust = () => {
      if (rootRef.current) {
        const rect = rootRef.current.getBoundingClientRect();
        setRootTop(rect.top);
      }
    };
    measureAndAdjust();
    window.addEventListener('resize', measureAndAdjust);
    return () => window.removeEventListener('resize', measureAndAdjust);
  }, []);

  const handleSkillChange = (id: string) => {
    setSkillId(id);
    const skill = skills.find(s => s.id === id);
    if (!skill) return;
    if (skill.defaultModel) setModel(skill.defaultModel);
    if (skill.defaultVectorStoreIds?.length) setVectorStoreIds(skill.defaultVectorStoreIds);
  };

  const handleTeamChange = async (nextTeamId: string) => {
    setTeamId(nextTeamId);
    setKeyError(null);
    const team = teams.find(t => t.team_id === nextTeamId);
    const teamStores = team?.object_permission?.vector_stores;
    if (teamStores?.length) setVectorStoreIds(teamStores);

    if (!keyVal.token) return;
    try {
      const keyInfo = await chatApi.mintChatKey({
        ...(config.maxRequestBudget != null ? { max_budget: config.maxRequestBudget } : {}),
        ...(nextTeamId ? { team_id: nextTeamId } : {}),
      });
      const previousKey = keyVal.token;
      setKeyVal({
        alias: keyInfo.key_alias,
        token: keyInfo.key,
        expiresAt: keyInfo.expires_at ? Date.parse(keyInfo.expires_at) : undefined,
      });
      chatApi.deleteChatKey(previousKey).catch(() => {});
    } catch (err: any) {
      setKeyError(err.message ?? 'Failed to mint a chat key for this team');
    }
  };

  const handleSend = async () => {
    if ((!input.trim() && staged.files.length === 0) || isStreaming) return;

    if (config.teamRequired && !effectiveTeamId) {
      setKeyError('Select a team before sending a message.');
      return;
    }

    let currentKey = keyVal;
    let minted = false;
    const expired =
      !!currentKey.expiresAt && currentKey.expiresAt - Date.now() < KEY_REMINT_SKEW_MS;

    if (!currentKey.token || (expired && !chat.activeThread)) {
      try {
        const keyInfo = await chatApi.mintChatKey({
          ...(config.maxRequestBudget != null ? { max_budget: config.maxRequestBudget } : {}),
          ...(effectiveTeamId ? { team_id: effectiveTeamId } : {}),
        });
        currentKey = {
          alias: keyInfo.key_alias,
          token: keyInfo.key,
          expiresAt: keyInfo.expires_at ? Date.parse(keyInfo.expires_at) : undefined,
        };
        setKeyVal(currentKey);
        setKeyError(null);
        minted = true;
      } catch (err: any) {
        setKeyError(err.message ?? 'Failed to mint a chat key');
        return;
      }
    }

    const text = input.trim();
    const activeUrlMatch = text.match(URL_TOKEN_RE)?.[1];
    const attachedUrl =
      activeUrlMatch && urlContext.preview?.url === activeUrlMatch
        ? { url: urlContext.preview.url, title: urlContext.preview.title }
        : undefined;
    const files = staged.files.length > 0 ? staged.files : undefined;

    if (!chat.activeThread) {
      pendingSendRef.current = { text, attachedUrl, files };
      chat.newThread(currentKey);
    } else if (minted) {
      pendingSendRef.current = { text, attachedUrl, files };
    } else {
      chat.sendMessage(text, attachedUrl, undefined, files);
    }

    setInput('');
    urlContext.reset();
    staged.clear();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await chat.importThread(file);
      setImportError(null);
    } catch (err: any) {
      setImportError(err.message ?? 'Failed to import thread');
    }
  };

  const handleAttachFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    await staged.add(picked);
  };

  const handleShowSources = () => {
    setContextTab('sources');
    setRightPanelCollapsed(false);
  };

  const lastTurnUsage = chat.activeThread?.lastTurnUsage ?? null;
  const totalTokens = chat.activeThread?.totalTokens ?? 0;
  const selectedSkill = skills.find(s => s.id === skillId);
  const railCitations = useMemo(() => {
    if (chat.citations.length > 0) return chat.citations;
    return citationsFromLastAssistant(messages);
  }, [chat.citations, messages]);

  return {
    activeThreadId,
    attachInputRef,
    chat,
    compareAnchor,
    compareModels,
    composerInputRef,
    config,
    configError,
    contextTab,
    customSystemPrompt,
    effectiveTeamId,
    focusId,
    handleAttachFiles,
    handleEnableCompare,
    handleImportFile,
    handleKeyDown,
    handleSend,
    handleShowSources,
    handleSkillChange,
    handleTeamChange,
    importError,
    input,
    isAtBottom,
    isStreaming,
    keyError,
    keyVal,
    lastTurnUsage,
    messages,
    messagesScrollRef,
    model,
    railCitations,
    reasoningEffort,
    rightPanel,
    rightPanelCollapsed,
    rootRef,
    rootTop,
    scrollToBottom,
    searchInputRef,
    selectedSkill,
    selectedTeam,
    setCompareAnchor,
    setConfigError,
    setContextTab,
    setCustomSystemPrompt,
    setFocusId,
    setInput,
    setKeyError,
    setModel,
    setReasoningEffort,
    setRightPanelCollapsed,
    setSidebarCollapsed,
    setToneId,
    setVectorStoreIds,
    setVerbosityId,
    setWebSearch,
    sidebarCollapsed,
    skillId,
    skills,
    staged,
    teams,
    teamsError,
    teamsLoading,
    totalTokens,
    traits,
    traitsLoading,
    toneId,
    urlContext,
    verbosityId,
    vectorStoreIds,
    webSearch,
  };
}

type ChatSessionValue = ReturnType<typeof useChatSessionState>;
const ChatSessionContext = createContext<ChatSessionValue | null>(null);

function ChatSessionProviderInner({ children }: React.PropsWithChildren<{}>) {
  const value = useChatSessionState();
  return <ChatSessionContext.Provider value={value}>{children}</ChatSessionContext.Provider>;
}

/** Keeps one chat engine alive across the full page and the optional global drawer. */
export function ChatSessionProvider({ children }: React.PropsWithChildren<{}>) {
  const parent = useContext(ChatSessionContext);
  if (parent) return <>{children}</>;
  return <ChatSessionProviderInner>{children}</ChatSessionProviderInner>;
}

export function useChatSession(): ChatSessionValue {
  const value = useContext(ChatSessionContext);
  if (!value) throw new Error('useChatSession must be used within ChatSessionProvider');
  return value;
}
