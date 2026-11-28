const { Client } = require('pg');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const dotenv = require('dotenv');

module.exports = async () => {
  const root = path.resolve(__dirname, '..');
  dotenv.config({ path: path.join(root, '.env') });
  dotenv.config({ path: path.resolve(root, '..', '.env') });

  if (!process.env.DATABASE_URL_TEST) {
    throw new Error(
      'DATABASE_URL_TEST is required. Set it in backend/.env to a disposable PostgreSQL database.'
    );
  }

  const primaryUrl = process.env.DATABASE_URL;
  const testUrl = new URL(process.env.DATABASE_URL_TEST);
  const testDatabase = decodeURIComponent(testUrl.pathname.replace(/^\/+/, ''));
  if (!primaryUrl) {
    throw new Error('DATABASE_URL is required to verify the test database is isolated.');
  }

  const primary = new URL(primaryUrl);
  const primaryDatabase = decodeURIComponent(primary.pathname.replace(/^\/+/, ''));
  if (
    testUrl.hostname !== primary.hostname ||
    (testUrl.port || '5432') !== (primary.port || '5432') ||
    testDatabase === primaryDatabase
  ) {
    throw new Error('DATABASE_URL_TEST must use a separate database on the configured PostgreSQL server.');
  }
  if (!/_test$/i.test(testDatabase)) {
    throw new Error('The disposable test database name must end in "_test".');
  }

  const databaseAdmin = new Client({ connectionString: primaryUrl });
  try {
    await databaseAdmin.connect();
    const existing = await databaseAdmin.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [testDatabase]
    );
    if (existing.rowCount === 0) {
      const quotedName = `"${testDatabase.replace(/"/g, '""')}"`;
      await databaseAdmin.query(`CREATE DATABASE ${quotedName}`);
    }
  } catch (error) {
    throw new Error(
      `Could not prepare DATABASE_URL_TEST. Create the disposable database manually or grant CREATEDB. ${error.message}`
    );
  } finally {
    await databaseAdmin.end();
  }

  const testEnv = {
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL_TEST: process.env.DATABASE_URL_TEST,
  };
  const prismaCli = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: root,
    env: testEnv,
    stdio: 'inherit',
  });
  execFileSync(process.execPath, [path.join(root, 'test', 'seedGlobal.js')], {
    cwd: root,
    env: testEnv,
    stdio: 'inherit',
  });
};
