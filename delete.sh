#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
DB_PATH="$SCRIPT_DIR/data/tipspromenad.db"

if [[ $# -lt 1 ]]; then
  echo "Usage: ./delete.sh <namn>"
  exit 1
fi

PLAYER_NAME="$*"

if [[ ! -f "$DB_PATH" ]]; then
  echo "Databasen hittades inte: $DB_PATH"
  exit 1
fi

cd "$SCRIPT_DIR"

PLAYER_NAME="$PLAYER_NAME" node <<'NODE'
const path = require("path");
const Database = require("better-sqlite3");

const dbPath = path.join(process.cwd(), "data", "tipspromenad.db");
const playerName = String(process.env.PLAYER_NAME || "").trim();

if (!playerName) {
  console.error("Namn saknas.");
  process.exit(1);
}

const db = new Database(dbPath);
const player = db.prepare("SELECT id, name FROM players WHERE name = ? COLLATE NOCASE").get(playerName);

if (!player) {
  console.error(`Ingen spelare hittades med namn: ${playerName}`);
  process.exit(1);
}

const deletePlayer = db.transaction(() => {
  const deletedAnswers = db.prepare("DELETE FROM answers WHERE player_id = ?").run(player.id).changes;
  const deletedPlayers = db.prepare("DELETE FROM players WHERE id = ?").run(player.id).changes;
  return { deletedAnswers, deletedPlayers };
});

const result = deletePlayer();

console.log(`Tog bort spelare: ${player.name}`);
console.log(`Borttagna svar: ${result.deletedAnswers}`);
console.log(`Borttagna spelare: ${result.deletedPlayers}`);
console.log("Be spelaren rensa webbplatsdata/localStorage i mobilen om den ska börja om direkt.");
NODE