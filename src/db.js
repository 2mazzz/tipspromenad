const path = require("path");
const Database = require("better-sqlite3");

function getDefaultDbPath() {
  return path.join(__dirname, "..", "data", "tipspromenad.db");
}

function initDb(dbPath = getDefaultDbPath()) {
  const db = new Database(dbPath);

  db.pragma("journal_mode = WAL");

  db.exec(`
    CREATE TABLE IF NOT EXISTS players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      token TEXT NOT NULL UNIQUE,
      tie_breaker_answer INTEGER,
      submitted_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS answers (
      player_id INTEGER NOT NULL,
      question_id INTEGER NOT NULL,
      answer TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (player_id, question_id),
      FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
    );
  `);

  const hasSubmittedAt = db
    .prepare("SELECT 1 FROM pragma_table_info('players') WHERE name = 'submitted_at'")
    .get();

  if (!hasSubmittedAt) {
    db.exec("ALTER TABLE players ADD COLUMN submitted_at TEXT");
  }

  const hasTieBreakerAnswer = db
    .prepare("SELECT 1 FROM pragma_table_info('players') WHERE name = 'tie_breaker_answer'")
    .get();

  if (!hasTieBreakerAnswer) {
    db.exec("ALTER TABLE players ADD COLUMN tie_breaker_answer INTEGER");
  }

  return db;
}

module.exports = {
  initDb,
  getDefaultDbPath
};
