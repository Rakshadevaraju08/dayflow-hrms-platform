const path = require('path');
const dotenv = require('dotenv');

// Load backend/.env first, then fallback to monorepo root .env if present
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const REQUIRED_VARS = ['DATABASE_URL', 'JWT_SECRET'];

const missingVars = REQUIRED_VARS.filter(
  (key) => !process.env[key] || String(process.env[key]).trim() === ''
);

if (missingVars.length > 0) {
  console.error(
    `[env] Missing required environment variable(s): ${missingVars.join(', ')}. ` +
    'Please set them in backend/.env or the root .env file.'
  );
  process.exit(1);
}

const nodeEnv = process.env.NODE_ENV || 'development';
const databaseUrl = nodeEnv === 'test'
  ? (process.env.DATABASE_URL_TEST || process.env.DATABASE_URL)
  : process.env.DATABASE_URL;

if (nodeEnv === 'test' && process.env.DATABASE_URL_TEST && databaseUrl === process.env.DATABASE_URL) {
  throw new Error('Tests must use DATABASE_URL_TEST, separate from DATABASE_URL.');
}

const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: nodeEnv,
  isProduction: nodeEnv === 'production',
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:5173',
  DATABASE_URL: databaseUrl,
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587,
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  MAIL_FROM: process.env.MAIL_FROM || '',
  APP_TIMEZONE: process.env.APP_TIMEZONE || 'Asia/Kolkata',
  CRON_SECRET: process.env.CRON_SECRET || '',
};

module.exports = env;
