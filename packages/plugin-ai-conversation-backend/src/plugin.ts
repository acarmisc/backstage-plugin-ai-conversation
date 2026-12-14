import { coreServices, createBackendPlugin } from '@backstage/backend-plugin-api';
import { actionsServiceRef } from '@backstage/backend-plugin-api/alpha';
import { catalogServiceRef } from '@backstage/plugin-catalog-node';
import { createRouter } from './router';

export const aiConversationPlugin = createBackendPlugin({
  pluginId: 'ai-conversation',
  register(reg) {
    reg.registerInit({
      deps: {
        httpRouter: coreServices.httpRouter,
        config: coreServices.rootConfig,
        logger: coreServices.logger,
        auth: coreServices.auth,
        catalog: catalogServiceRef,
        database: coreServices.database,
        urlReader: coreServices.urlReader,
        scheduler: coreServices.scheduler,
        httpAuth: coreServices.httpAuth,
        actions: actionsServiceRef,
      },
      async init({
        httpRouter,
        config,
        logger,
        auth,
        catalog,
        database,
        urlReader,
        scheduler,
        httpAuth,
        actions,
      }) {
        const router = await createRouter({
          config,
          logger,
          auth,
          catalog,
          database,
          urlReader,
          scheduler,
          httpAuth,
          actions,
        });
        httpRouter.use(router);
      },
    });
  },
});