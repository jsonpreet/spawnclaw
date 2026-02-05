import sqlite3 from 'sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const dbPath = join(__dirname, 'spawnclaw.db');

console.log('Initializing database...');

function initDatabase() {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath, (err) => {
      if (err) {
        reject(err);
        return;
      }
    });

    db.serialize(() => {
      db.run(`CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        wallet_address TEXT UNIQUE NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        package_type TEXT DEFAULT 'starter',
        has_paid INTEGER DEFAULT 0,
        api_key TEXT,
        blocked_at DATETIME,
        blocked_reason TEXT
      );`);

      db.run(`CREATE TABLE IF NOT EXISTS instances (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        activator TEXT DEFAULT 'general',
        channel TEXT NOT NULL,
        channel_config TEXT,
        selected_models TEXT DEFAULT '[]',
        gateway_endpoint TEXT,
        container_id TEXT,
        status TEXT DEFAULT 'pending',
        memory TEXT DEFAULT '512m',
        cpus TEXT DEFAULT '1',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
      );`);

      db.run(`CREATE TABLE IF NOT EXISTS instances_channels (
        id TEXT PRIMARY KEY,
        instance_id TEXT NOT NULL,
        channel_type TEXT NOT NULL,
        token TEXT,
        allowlist TEXT,
        FOREIGN KEY (instance_id) REFERENCES instances (id) ON DELETE CASCADE
      );`);

      db.run(`CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        amount REAL NOT NULL,
        currency TEXT NOT NULL,
        status TEXT NOT NULL,
        external_id TEXT,
        package_type TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
      );`);

      db.run(`CREATE INDEX IF NOT EXISTS idx_users_wallet ON users(wallet_address)`);
      db.run(`CREATE INDEX IF NOT EXISTS idx_instances_user ON instances(user_id)`);
      db.run(`CREATE INDEX IF NOT EXISTS idx_instances_status ON instances(status)`);
      db.run(`CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id)`);
      db.run(`CREATE INDEX IF NOT EXISTS idx_payments_external ON payments(external_id)`);
    });

    db.close((err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

initDatabase()
  .then(() => {
    console.log('Database initialization complete');
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });

export { initDatabase };
