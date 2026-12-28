'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');

let pgPool = null;
let pgliteInstance = null;
let currentMode = null;
let currentDataDir = null;

function resolveDbMode() {
  if (process.env.DATABASE_URL && process.env.AIEL_DB_DRIVER !== 'pglite') {
    return 'pg';
  }
  return 'pglite';
}

async function getEngine() {
  const mode = resolveDbMode();
  if (mode === 'pg') {
    if (!pgPool) {
      const { Pool } = require('pg');
      pgPool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.DATABASE_SSL === 'false' ? false : (process.env.DATABASE_URL.includes('localhost') || process.env.DATABASE_URL.includes('127.0.0.1') ? false : { rejectUnauthorized: false })
      });
      currentMode = 'pg';
    }
    return { mode: 'pg', engine: pgPool };
  }

  const defaultDir = process.env.VERCEL
    ? path.join(os.tmpdir(), 'aiel-pgdata')
    : path.join(process.cwd(), '.local-db');
  const targetDir = process.env.PGLITE_DATA_DIR || defaultDir;
  if (!pgliteInstance || currentDataDir !== targetDir) {
    const { PGlite } = require('@electric-sql/pglite');
    if (targetDir !== ':memory:' && !targetDir.startsWith('memory://')) {
      fs.mkdirSync(targetDir, { recursive: true });
      pgliteInstance = new PGlite(targetDir);
    } else {
      pgliteInstance = new PGlite();
    }
    currentDataDir = targetDir;
    currentMode = 'pglite';
  }
  return { mode: 'pglite', engine: pgliteInstance };
}

async function query(sql, params = []) {
  const { mode, engine } = await getEngine();
  if (mode === 'pg') {
    return engine.query(sql, params);
  }
  return engine.query(sql, params);
}

async function exec(sql) {
  const { mode, engine } = await getEngine();
  if (mode === 'pg') {
    return engine.query(sql);
  }
  return engine.exec(sql);
}

async function transaction(fn) {
  const { mode, engine } = await getEngine();
  if (mode === 'pg') {
    const client = await engine.connect();
    try {
      await client.query('BEGIN');
      const res = await fn(client);
      await client.query('COMMIT');
      return res;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
  return engine.transaction(fn);
}

async function closeDb() {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  if (pgliteInstance) {
    await pgliteInstance.close();
    pgliteInstance = null;
  }
  currentMode = null;
  currentDataDir = null;
}

module.exports = { query, exec, transaction, closeDb, getMode: () => currentMode || resolveDbMode() };
