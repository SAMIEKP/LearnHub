import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRouter from './routes/auth.js';
import resourcesRouter from './routes/resources.js';
import assistantRouter from './routes/assistant.js';
import socialRouter from './routes/social.js';
import eventsRouter from './routes/events.js';
import notificationsRouter from './routes/notifications.js';

export const app = express();

app.use(helmet());
app.use((request, response, next) => cors({
  origin: (origin, callback) => {
    if (!origin || origin === env.clientOrigin) {
      callback(null, true);
      return;
    }

    try {
      const clientUrl = new URL(origin);
      callback(
        null,
        clientUrl.protocol === 'http:'
          && clientUrl.hostname === request.hostname
          && clientUrl.port === '3000',
      );
    } catch {
      callback(null, false);
    }
  },
  credentials: true,
})(request, response, next));
app.use(express.json({ limit: '8mb' }));

app.get('/health', (_request, response) => {
  response.json({
    status: 'ok',
    service: 'learnhub-backend',
    environment: env.nodeEnv,
  });
});

app.use('/api/auth', authRouter);
app.use('/api/resources', resourcesRouter);
app.use('/api/social', socialRouter);
app.use('/api/events', eventsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/assistant', assistantRouter);

app.use(notFoundHandler);
app.use(errorHandler);
