'use strict';
const fs = require('fs');
const path = require('path');
const db = require('./db');

async function runMigrations() {
  const migrationsDir = path.join(__dirname, '..', 'migrations');
  const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();
  await db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`);
  const appliedRes = await db.query('SELECT id FROM schema_migrations');
  const applied = new Set(appliedRes.rows.map(r => r.id));

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await db.exec(sql);
    await db.query('INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT (id) DO NOTHING', [file]);
  }
  return files;
}

if (require.main === module) {
  runMigrations()
    .then(files => {
      console.log('Applied migrations:', files.join(', '));
      return db.closeDb();
    })
    .catch(err => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { runMigrations };
