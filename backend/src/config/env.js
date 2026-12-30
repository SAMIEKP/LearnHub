import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const resolveBackendPath = (value) => path.isAbsolute(value) ? value : path.resolve(backendDirectory, value);

dotenv.config({ path: path.join(backendDirectory, '.env') });

const numberFromEnv = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: numberFromEnv(process.env.PORT, 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
  apiPublicOrigin: process.env.API_PUBLIC_ORIGIN || `http://localhost:${numberFromEnv(process.env.PORT, 4000)}`,
  databasePath: resolveBackendPath(process.env.DATABASE_PATH || 'data/learnhub.sqlite'),
  uploadDirectory: resolveBackendPath(process.env.UPLOAD_DIRECTORY || 'uploads'),
  assistantProxyKey: process.env.ASSISTANT_PROXY_KEY || '',
  assistantServiceUrl: process.env.ASSISTANT_SERVICE_URL || 'http://localhost:5001/assistant/chat',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: numberFromEnv(process.env.SMTP_PORT, 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPassword: process.env.SMTP_PASSWORD || '',
  smtpFrom: process.env.SMTP_FROM || '',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  facebookAppId: process.env.FACEBOOK_APP_ID || '',
  facebookAppSecret: process.env.FACEBOOK_APP_SECRET || '',
});
