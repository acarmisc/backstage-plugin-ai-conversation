import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Divider,
  Drawer,
  Fab,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Popover,
  Tooltip,
  Typography,
} from '@mui/material';
import AddCommentIcon from '@mui/icons-material/AddComment';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CloseIcon from '@mui/icons-material/Close';
import HistoryIcon from '@mui/icons-material/History';
import OpenInFullIcon from '@mui/icons-material/OpenInFull';
import { useLocation, useNavigate } from 'react-router-dom';

import { useStickToBottom } from '../hooks/useStickToBottom';
import { ChatComposer } from './ChatComposer';
import { ErrorBanner } from './ErrorBanner';
import { MessageList } from './MessageList';
import { StreamingAvatar } from './StreamingAvatar';
import { TeamPicker } from './TeamPicker';
import { useChatSession } from './ChatSession';

/** Global, non-modal chat surface. The app children stay interactive beside it. */
export function ChatDrawer({ children }: React.PropsWithChildren<{}>) {
  const session = useChatSession();
  const {
    chat,
    config,
    configError,
    customSystemPrompt,
    effectiveTeamId,
    focusId,
    handleAttachFiles,
    handleKeyDown,
    handleSend,
    handleShowSources,
    handleSkillChange,
    handleTeamChange,
    input,
    isStreaming,
    keyError,
    messages,
    model,
    reasoningEffort,
    selectedTeam,
    setConfigError,
    setCustomSystemPrompt,
    setFocusId,
    setInput,
    setKeyError,
    setModel,
    setReasoningEffort,
    setToneId,
    setVectorStoreIds,
    setVerbosityId,
    setWebSearch,
    skillId,
    skills,
    staged,
    teams,
    teamsError,
    teamsLoading,
    traits,
    traitsLoading,
    urlContext,
    verbosityId,
    vectorStoreIds,
    webSearch,
  } = session;
  const [open, setOpen] = useState(false);
  const [historyAnchor, setHistoryAnchor] = useState<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const isFullPage = location.pathname.startsWith('/ai-conversation');
  useStickToBottom(scrollRef, [messages, isStreaming]);

  useEffect(() => {
    if (isFullPage) setOpen(false);
  }, [isFullPage]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === '/') {
        event.preventDefault();
        if (!isFullPage) setOpen(value => !value);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullPage]);

  const openFullPage = () => {
    setOpen(false);
    setHistoryAnchor(null);
    navigate('/ai-conversation');
  };

  return (
    <>
      {children}
      {!isFullPage && !open && (
        <Tooltip title="Open AI chat (Ctrl+/ or ⌘+/)">
          <Fab
            color="primary"
            aria-label="Open AI chat"
            onClick={() => setOpen(true)}
            sx={{ position: 'fixed', right: 24, bottom: 24, zIndex: theme => theme.zIndex.fab }}
          >
            <AutoAwesomeIcon />
          </Fab>
        </Tooltip>
      )}
      <Drawer
        anchor="right"
        open={open && !isFullPage}
        onClose={() => setOpen(false)}
        ModalProps={{
          hideBackdrop: true,
          disableScrollLock: true,
          disableEnforceFocus: true,
        }}
        PaperProps={{
          role: 'dialog',
          'aria-label': 'AI conversation',
          sx: {
            width: { xs: '100vw', sm: 460 },
            maxWidth: '100vw',
            height: '100dvh',
            display: 'flex',
            flexDirection: 'column',
          },
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1.5 }}>
          <StreamingAvatar label="AI" size={32} isStreaming={isStreaming} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" noWrap>
              {chat.activeThread?.title || 'AI conversation'}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {selectedTeam?.team_alias || effectiveTeamId || 'Select a team to start'}
            </Typography>
          </Box>
          <Tooltip title="New chat">
            <IconButton aria-label="New chat" onClick={() => chat.newThread()}>
              <AddCommentIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Conversation history">
            <IconButton
              aria-label="Conversation history"
              aria-expanded={Boolean(historyAnchor)}
              onClick={event => setHistoryAnchor(event.currentTarget)}
            >
              <HistoryIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Open full page">
            <IconButton aria-label="Open AI chat full page" onClick={openFullPage}>
              <OpenInFullIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Close chat">
            <IconButton aria-label="Close AI chat" onClick={() => setOpen(false)}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
        <Divider />

        <Popover
          open={Boolean(historyAnchor)}
          anchorEl={historyAnchor}
          onClose={() => setHistoryAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <Box sx={{ width: 360, maxWidth: '90vw', maxHeight: 420, overflowY: 'auto', py: 1 }}>
            <Typography variant="overline" sx={{ px: 2, py: 1 }}>
              Conversations
            </Typography>
            {chat.threads.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 2 }}>
                No conversations yet
              </Typography>
            ) : (
              <List dense disablePadding>
                {chat.threads.map(thread => (
                  <ListItemButton
                    key={thread.id}
                    selected={thread.id === chat.activeThread?.id}
                    onClick={() => {
                      chat.selectThread(thread.id);
                      setHistoryAnchor(null);
                    }}
                  >
                    <ListItemText
                      primary={thread.title}
                      secondary={new Date(thread.updatedAt).toLocaleDateString()}
                      primaryTypographyProps={{ noWrap: true }}
                    />
                  </ListItemButton>
                ))}
              </List>
            )}
          </Box>
        </Popover>

        <Box sx={{ px: 2, pt: 1, display: 'grid', gap: 1 }}>
          {chat.error && <ErrorBanner error={chat.error} onDismiss={chat.clearError} />}
          {configError && (
            <ErrorBanner
              error={`Couldn't load chat defaults: ${configError}`}
              onDismiss={() => setConfigError(null)}
            />
          )}
          {keyError && (
            <ErrorBanner
              error={keyError}
              onDismiss={() => setKeyError(null)}
              severity={keyError.includes('Select a team') ? 'warning' : undefined}
              plain={keyError.includes('Select a team')}
            />
          )}
        </Box>

        <Box ref={scrollRef} sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
          {messages.length === 0 ? (
            <Box sx={{ px: 3, py: 5, textAlign: 'center' }}>
              <StreamingAvatar label="AI" size={44} isStreaming={false} />
              <Typography variant="h6" sx={{ mt: 2, mb: 1 }}>
                How can I help?
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                Ask a question here, or open the full page for advanced controls.
              </Typography>
              {config.teamRequired && !effectiveTeamId && (
                <Alert severity="info" sx={{ textAlign: 'left' }}>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>
                    Choose a team to start chatting
                  </Typography>
                  <TeamPicker
                    value={effectiveTeamId}
                    onChange={handleTeamChange}
                    teams={teams}
                    loading={teamsLoading}
                    error={teamsError}
                    required={config.teamRequired}
                  />
                </Alert>
              )}
            </Box>
          ) : (
            <MessageList
              messages={messages}
              streamingMessageIds={chat.streamingMessageIds}
              onFeedback={chat.submitFeedback}
              onRegenerate={chat.regenerateFrom}
              onEditAndResend={chat.editAndResend}
              onShowSources={() => {
                handleShowSources();
                openFullPage();
              }}
              modelLabel={model}
            />
          )}
        </Box>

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
          toneId={session.toneId}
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
      </Drawer>
    </>
  );
}
