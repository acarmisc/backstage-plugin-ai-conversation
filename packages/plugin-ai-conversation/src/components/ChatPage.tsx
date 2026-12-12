import React from 'react';
import { Box, Fab, Tooltip } from '@mui/material';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';

import { threadToMarkdown } from '../utils/threadMarkdown';
import { useChatShortcuts } from '../hooks/useChatShortcuts';
import { ChatComposer } from './ChatComposer';
import { MessageList } from './MessageList';
import { ThreadSidebar } from './ThreadSidebar';
import { ChatHeader } from './ChatHeader';
import { WelcomeScreen } from './WelcomeScreen';
import { ErrorBanner } from './ErrorBanner';
import { ContextPanel } from './ContextPanel';
import { ComparePopover } from './ComparePopover';
import { ChatSessionProvider, useChatSession } from './ChatSession';

const CHAT_MAX_WIDTH = 820;

const ChatPageContent: React.FC = () => {
  const {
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
  } = useChatSession();

  useChatShortcuts({
    onNewChat: () => chat.newThread(),
    onSearch: () => {
      setSidebarCollapsed(false);
      setTimeout(() => searchInputRef.current?.focus(), 0);
    },
    onToggleSidebar: () => setSidebarCollapsed(v => !v),
    onStop: isStreaming ? chat.stopGeneration : undefined,
    onFocusComposer: () => composerInputRef.current?.focus(),
  });

  return (
    <Box
      ref={rootRef}
      sx={{
        display: 'flex',
        bgcolor: 'background.default',
        color: 'text.primary',
        height: rootTop > 0 ? `calc(100dvh - ${rootTop}px)` : '100dvh',
        overflow: 'hidden',
      }}
    >
      <ThreadSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed(v => !v)}
        config={config}
        threads={chat.threads}
        activeThreadId={activeThreadId}
        onNewThread={() => chat.newThread()}
        onSelectThread={chat.selectThread}
        onDeleteThread={chat.deleteThread}
        onTogglePin={chat.togglePin}
        onRenameThread={chat.renameThread}
        onExportThread={chat.exportThread}
        onExportMarkdown={chat.exportThreadMarkdown}
        onImportFile={handleImportFile}
        importError={importError}
        searchInputRef={searchInputRef}
      />

      <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center', overflow: 'hidden' }}>
        <Box
          sx={{
            width: '100%',
            maxWidth: CHAT_MAX_WIDTH,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <ChatHeader
            title={chat.activeThread?.title || 'New conversation'}
            onRenameThread={
              chat.activeThread
                ? (newTitle) => chat.renameThread(chat.activeThread!.id, newTitle)
                : undefined
            }
            skill={selectedSkill}
            vectorStoreCount={vectorStoreIds.length}
            webSearch={webSearch}
            compareMode={chat.activeThread?.mode === 'compare'}
            compareModelCount={chat.activeThread?.compareModels?.length}
            onToggleRightPanel={() => setRightPanelCollapsed(v => !v)}
            onCopyAsMarkdown={() => {
              if (chat.activeThread) {
                const md = threadToMarkdown(chat.activeThread);
                navigator.clipboard.writeText(md).catch(() => {});
              }
            }}
            onExportMarkdown={() => {
              if (chat.activeThread) chat.exportThreadMarkdown(chat.activeThread.id);
            }}
            onExportJSON={() => {
              if (chat.activeThread) chat.exportThread(chat.activeThread.id);
            }}
            onCompareClick={el => setCompareAnchor(el)}
          />
          <ComparePopover
            open={!!compareAnchor}
            anchorEl={compareAnchor}
            onClose={() => setCompareAnchor(null)}
            models={compareModels}
            selectedTeam={selectedTeam}
            selectedModels={chat.activeThread?.compareModels ?? []}
            isEnabled={chat.activeThread?.mode === 'compare'}
            onEnable={handleEnableCompare}
            onDisable={() => chat.setCompareMode(false)}
          />

          {chat.error && (
            <Box sx={{ px: 2, pt: 1 }}>
              <ErrorBanner error={chat.error} onDismiss={chat.clearError} />
            </Box>
          )}
          {configError && (
            <Box sx={{ px: 2, pt: 1 }}>
              <ErrorBanner
                error={`Couldn't load chat defaults: ${configError}`}
                onDismiss={() => setConfigError(null)}
              />
            </Box>
          )}
          {keyError && (
            <Box sx={{ px: 2, pt: 1 }}>
              <ErrorBanner
                error={keyError}
                onDismiss={() => setKeyError(null)}
                severity={keyError.includes('Select a team') ? 'warning' : undefined}
                plain={keyError.includes('Select a team')}
              />
            </Box>
          )}
          {chat.compareUnavailable && (
            <Box sx={{ px: 2, pt: 1 }}>
              <ErrorBanner
                error="Multi-model compare is unavailable with the installed AI SDK version."
                onDismiss={chat.clearError}
              />
            </Box>
          )}

          <Box sx={{ flex: 1, overflowY: 'auto', minHeight: 0 }} ref={messagesScrollRef}>
            {messages.length === 0 ? (
              <WelcomeScreen
                config={config}
                selectedSkill={selectedSkill}
                selectedTeam={selectedTeam}
                selectedModel={model}
                teams={teams}
                teamsLoading={teamsLoading}
                teamsError={teamsError}
                skills={skills}
                teamId={effectiveTeamId}
                onTeamChange={handleTeamChange}
                onSkillSelect={handleSkillChange}
                onPromptClick={setInput}
              />
            ) : (
              <MessageList
                messages={messages}
                streamingMessageIds={chat.streamingMessageIds}
                onFeedback={chat.submitFeedback}
                onRegenerate={chat.regenerateFrom}
                onEditAndResend={chat.editAndResend}
                onShowSources={handleShowSources}
                modelLabel={model}
              />
            )}
            <div style={{ height: 16 }} />
          </Box>

          {!isAtBottom && (
            <Box sx={{ position: 'absolute', bottom: 120, left: '50%', transform: 'translateX(-50%)' }}>
              <Tooltip title="Scroll to bottom">
                <Fab size="small" aria-label="Scroll to bottom" onClick={() => scrollToBottom('smooth')}>
                  <KeyboardArrowDownIcon />
                </Fab>
              </Tooltip>
            </Box>
          )}

          <ChatComposer
            input={input}
            onInputChange={setInput}
            onKeyDown={handleKeyDown}
            onSend={handleSend}
            isStreaming={isStreaming}
            onStop={chat.stopGeneration}
            stagedFiles={staged.files}
            onRemoveStagedFile={staged.remove}
            attachError={staged.error}
            onDismissAttachError={staged.dismissError}
            attachInputRef={attachInputRef}
            composerInputRef={composerInputRef}
            onAttachFiles={handleAttachFiles}
            onAddFiles={staged.add}
            urlPreview={urlContext.preview}
            urlPreviewLoading={urlContext.loading}
            urlPreviewError={urlContext.error}
            onDismissUrlPreview={urlContext.dismiss}
            config={config}
            teams={teams}
            teamsLoading={teamsLoading}
            teamsError={teamsError}
            skills={skills}
            teamId={effectiveTeamId}
            onTeamChange={handleTeamChange}
            model={model}
            onModelChange={setModel}
            vectorStoreIds={vectorStoreIds}
            onVectorStoreIdsChange={setVectorStoreIds}
            teamVectorStores={selectedTeam?.object_permission?.vector_stores}
            skillId={skillId}
            onSkillChange={handleSkillChange}
            toneId={toneId}
            onToneChange={setToneId}
            focusId={focusId}
            onFocusChange={setFocusId}
            verbosityId={verbosityId}
            onVerbosityChange={setVerbosityId}
            reasoningEffort={reasoningEffort}
            onReasoningEffortChange={setReasoningEffort}
            webSearch={webSearch}
            onWebSearchChange={setWebSearch}
            customSystemPrompt={customSystemPrompt}
            onCustomSystemPromptChange={setCustomSystemPrompt}
            traits={traits}
            traitsLoading={traitsLoading}
            keySpend={chat.keySpend}
          />
        </Box>
      </Box>

      {!rightPanelCollapsed && (
        <>
          <Box
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize context panel"
            onPointerDown={rightPanel.onPointerDown}
            onDoubleClick={rightPanel.reset}
            sx={{
              width: '6px',
              flexShrink: 0,
              cursor: 'col-resize',
              bgcolor: 'transparent',
              transition: 'background-color 0.15s',
              '&:hover, &:active': { bgcolor: 'primary.main' },
            }}
          />
          <Box
            sx={{
              width: rightPanel.width,
              flexShrink: 0,
              borderLeft: 1,
              borderColor: 'divider',
              display: 'flex',
              flexDirection: 'column',
              overflowY: 'auto',
              overflowX: 'hidden',
            }}
          >
            <ContextPanel
              citations={railCitations}
              lastTurnUsage={lastTurnUsage}
              totalTokens={totalTokens}
              keySpend={chat.keySpend}
              keyAlias={keyVal.alias}
              keyExpiresAt={keyVal.expiresAt}
              tab={contextTab}
              onTabChange={setContextTab}
            />
          </Box>
        </>
      )}
    </Box>
  );
};

/** Standalone-compatible page; nested providers reuse the global drawer session. */
export const ChatPage: React.FC = () => (
  <ChatSessionProvider>
    <ChatPageContent />
  </ChatSessionProvider>
);
