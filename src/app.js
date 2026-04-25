const path = require("path");
const crypto = require("crypto");
const express = require("express");
const { initDb } = require("./db");
const { questions, choices } = require("./questions");

function createApp({ dbPath } = {}) {
  const db = initDb(dbPath);
  const app = express();
  const tieBreakerQuestion = "Hur många steg gick Johanna igår 24/4?";
  const tieBreakerCorrectAnswer = 6365;

  app.use(express.json());
  app.use(express.static(path.join(__dirname, "..", "public")));

  const findPlayerByTokenStmt = db.prepare(
    "SELECT id, name, token, tie_breaker_answer AS tieBreakerAnswer, submitted_at AS submittedAt FROM players WHERE token = ?"
  );
  const findPlayerByNameStmt = db.prepare(
    "SELECT id, name, token, tie_breaker_answer AS tieBreakerAnswer, submitted_at AS submittedAt FROM players WHERE name = ? COLLATE NOCASE"
  );
  const createPlayerStmt = db.prepare("INSERT INTO players (name, token) VALUES (?, ?)");
  const saveTieBreakerStmt = db.prepare("UPDATE players SET tie_breaker_answer = ? WHERE id = ?");
  const submitPlayerStmt = db.prepare("UPDATE players SET submitted_at = CURRENT_TIMESTAMP WHERE id = ?");
  const answersByPlayerStmt = db.prepare(
    "SELECT question_id AS questionId, answer, updated_at AS updatedAt FROM answers WHERE player_id = ?"
  );
  const saveAnswerStmt = db.prepare(
    `INSERT INTO answers (player_id, question_id, answer)
     VALUES (?, ?, ?)
     ON CONFLICT(player_id, question_id)
     DO UPDATE SET answer = excluded.answer, updated_at = CURRENT_TIMESTAMP`
  );

  function playerAnswersMap(playerId) {
    const rows = answersByPlayerStmt.all(playerId);
    return Object.fromEntries(rows.map((row) => [String(row.questionId), row.answer]));
  }

  function playerPayload(player) {
    return {
      name: player.name,
      token: player.token,
      answers: playerAnswersMap(player.id),
      tieBreakerQuestion,
      tieBreakerAnswer: Number.isInteger(player.tieBreakerAnswer) ? player.tieBreakerAnswer : null,
      submitted: Boolean(player.submittedAt),
      submittedAt: player.submittedAt || null,
      questionCount: questions.length
    };
  }

  app.get("/api/questions", (_req, res) => {
    res.json({
      questions: questions.map((q) => ({
        id: q.id,
        text: q.text,
        options: q.options
      })),
      tieBreakerQuestion
    });
  });

  app.post("/api/session", (req, res) => {
    const name = String(req.body?.name || "").trim();
    const existingToken = String(req.body?.token || "").trim();

    if (existingToken) {
      const byToken = findPlayerByTokenStmt.get(existingToken);
      if (byToken) {
        return res.json(playerPayload(byToken));
      }
    }

    if (!name) {
      return res.status(400).json({ error: "Namn måste anges" });
    }

    if (name.length > 40) {
      return res.status(400).json({ error: "Namn får max vara 40 tecken" });
    }

    let player = findPlayerByNameStmt.get(name);
    if (!player) {
      const token = crypto.randomUUID();
      createPlayerStmt.run(name, token);
      player = findPlayerByTokenStmt.get(token);
    }

    return res.json(playerPayload(player));
  });

  app.get("/api/me", (req, res) => {
    const token = String(req.query.token || "").trim();
    if (!token) {
      return res.status(400).json({ error: "Token saknas" });
    }

    const player = findPlayerByTokenStmt.get(token);
    if (!player) {
      return res.status(404).json({ error: "Spelare hittades inte" });
    }

    return res.json(playerPayload(player));
  });

  app.post("/api/answer", (req, res) => {
    const token = String(req.body?.token || "").trim();
    const questionId = Number(req.body?.questionId);
    const answer = String(req.body?.answer || "").toLowerCase();

    if (!token) {
      return res.status(400).json({ error: "Token saknas" });
    }

    if (!Number.isInteger(questionId) || questionId < 1 || questionId > questions.length) {
      return res.status(400).json({ error: "Ogiltigt frågenummer" });
    }

    if (!choices.includes(answer)) {
      return res.status(400).json({ error: "Svar måste vara 1, x eller 2" });
    }

    const player = findPlayerByTokenStmt.get(token);
    if (!player) {
      return res.status(404).json({ error: "Spelare hittades inte" });
    }

    if (player.submittedAt) {
      return res.status(400).json({ error: "Du har redan lämnat in" });
    }

    saveAnswerStmt.run(player.id, questionId, answer);
    return res.json({ ok: true });
  });

  app.post("/api/submit", (req, res) => {
    const token = String(req.body?.token || "").trim();
    if (!token) {
      return res.status(400).json({ error: "Token saknas" });
    }

    const player = findPlayerByTokenStmt.get(token);
    if (!player) {
      return res.status(404).json({ error: "Spelare hittades inte" });
    }

    if (!Number.isInteger(player.tieBreakerAnswer)) {
      return res.status(400).json({ error: "Utslagsfrågan måste besvaras med ett nummer" });
    }

    if (!player.submittedAt) {
      submitPlayerStmt.run(player.id);
    }

    return res.json({ ok: true });
  });

  app.post("/api/tiebreaker", (req, res) => {
    const token = String(req.body?.token || "").trim();
    const rawAnswer = req.body?.answer;

    if (!token) {
      return res.status(400).json({ error: "Token saknas" });
    }

    const player = findPlayerByTokenStmt.get(token);
    if (!player) {
      return res.status(404).json({ error: "Spelare hittades inte" });
    }

    if (player.submittedAt) {
      return res.status(400).json({ error: "Du har redan lämnat in" });
    }

    const answerNumber = typeof rawAnswer === "number" ? rawAnswer : Number(rawAnswer);
    if (!Number.isInteger(answerNumber)) {
      return res.status(400).json({ error: "Utslagsfrågan måste vara ett heltal" });
    }

    if (answerNumber < 0) {
      return res.status(400).json({ error: "Utslagsfrågan måste vara 0 eller högre" });
    }

    saveTieBreakerStmt.run(answerNumber, player.id);
    return res.json({ ok: true });
  });

  app.get("/api/leaderboard", (_req, res) => {
    const allPlayers = db
      .prepare("SELECT id, name, tie_breaker_answer AS tieBreakerAnswer FROM players WHERE submitted_at IS NOT NULL ORDER BY name COLLATE NOCASE")
      .all();

    const allAnswers = db
      .prepare("SELECT player_id AS playerId, question_id AS questionId, answer, updated_at AS updatedAt FROM answers")
      .all();

    const answerKey = new Map(
      questions
        .filter((q) => q.correctOption)
        .map((q) => [q.id, q.correctOption.toLowerCase()])
    );
    const hasAnswerKey = answerKey.size > 0;

    const answersByPlayer = new Map();
    for (const answer of allAnswers) {
      if (!answersByPlayer.has(answer.playerId)) {
        answersByPlayer.set(answer.playerId, []);
      }
      answersByPlayer.get(answer.playerId).push(answer);
    }

    const rows = allPlayers.map((player) => {
      const answers = answersByPlayer.get(player.id) || [];
      const score = answers.reduce((sum, row) => {
        if (answerKey.get(row.questionId) === row.answer.toLowerCase()) {
          return sum + 1;
        }
        return sum;
      }, 0);

      const lastUpdated = answers
        .map((row) => row.updatedAt)
        .sort()
        .slice(-1)[0] || null;

      return {
        name: player.name,
        score,
        answeredCount: answers.length,
        tieBreakerAnswer: Number.isInteger(player.tieBreakerAnswer) ? player.tieBreakerAnswer : null,
        tieBreakerDelta: Number.isInteger(player.tieBreakerAnswer)
          ? Math.abs(player.tieBreakerAnswer - tieBreakerCorrectAnswer)
          : null,
        lastUpdated
      };
    });

    rows.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.answeredCount !== a.answeredCount) return b.answeredCount - a.answeredCount;
      const aDelta = Number.isInteger(a.tieBreakerDelta) ? a.tieBreakerDelta : Number.POSITIVE_INFINITY;
      const bDelta = Number.isInteger(b.tieBreakerDelta) ? b.tieBreakerDelta : Number.POSITIVE_INFINITY;
      if (aDelta !== bDelta) return aDelta - bDelta;
      if ((a.lastUpdated || "") !== (b.lastUpdated || "")) return (a.lastUpdated || "").localeCompare(b.lastUpdated || "");
      return a.name.localeCompare(b.name, "sv");
    });

    const ranked = rows.map((row, index) => ({
      rank: index + 1,
      ...row
    }));

    res.json({
      hasAnswerKey,
      tieBreakerQuestion,
      rows: ranked
    });
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  return app;
}

module.exports = {
  createApp
};
