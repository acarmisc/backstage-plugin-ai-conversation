import React from 'react';
import { Chat as ChatIcon, BarChart as BarChartIcon } from '@mui/icons-material';
import {
  createFrontendPlugin,
  createFrontendModule,
  ApiBlueprint,
  PageBlueprint,
  fetchApiRef,
} from '@backstage/frontend-plugin-api';
import { AppRootWrapperBlueprint } from '@backstage/plugin-app-react';
import { aiConversationApiRef, AiConversationApi } from './api';
import { ChatSessionProvider } from './components/ChatSession';
import { ChatDrawer } from './components/ChatDrawer';

const liteLlmChatApi = ApiBlueprint.make({
  params: defineParams =>
    defineParams({
      api: aiConversationApiRef,
      deps: { fetchApi: fetchApiRef },
      factory: ({ fetchApi }) => new AiConversationApi(fetchApi),
    }),
});

const chatPage = PageBlueprint.make({
  params: {
    path: '/ai-conversation',
    title: 'AI Chat',
    icon: <ChatIcon />,
    loader: async () => {
      const { ChatPage } = await import('./components/ChatPage');
      return <ChatPage />;
    },
  },
});

const analyticsPage = PageBlueprint.make({
  name: 'analytics',
  params: {
    path: '/ai-conversation/analytics',
    title: 'AI Chat Analytics',
    icon: <BarChartIcon />,
    loader: async () => {
      const { AnalyticsPage } = await import('./components/AnalyticsPage');
      return <AnalyticsPage />;
    },
  },
});

export const aiConversationPlugin = createFrontendPlugin({
  pluginId: 'ai-conversation',
  extensions: [liteLlmChatApi, chatPage, analyticsPage],
});

/** Optional global drawer. It shares the page's chat session when both are installed. */
export const aiConversationDrawerModule = createFrontendModule({
  pluginId: 'app',
  extensions: [
    AppRootWrapperBlueprint.make({
      name: 'ai-conversation-drawer',
      params: {
        component: ({ children }) => (
          <ChatSessionProvider>
            <ChatDrawer>{children}</ChatDrawer>
          </ChatSessionProvider>
        ),
      },
    }),
  ],
});