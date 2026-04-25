const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const request = require("supertest");
const { createApp } = require("../src/app");

function makeDbPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tipspromenad-test-"));
  return path.join(dir, "test.db");
}

test("creates session and restores answers", async () => {
  const app = createApp({ dbPath: makeDbPath() });

  const sessionRes = await request(app).post("/api/session").send({ name: "Tomas" });
  assert.equal(sessionRes.status, 200);
  assert.equal(sessionRes.body.name, "Tomas");
  assert.ok(sessionRes.body.token);

  const answerRes = await request(app)
    .post("/api/answer")
    .send({ token: sessionRes.body.token, questionId: 1, answer: "x" });
  assert.equal(answerRes.status, 200);

  const meRes = await request(app).get(`/api/me?token=${sessionRes.body.token}`);
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.answers["1"], "x");
});

test("rejects invalid answer option", async () => {
  const app = createApp({ dbPath: makeDbPath() });
  const sessionRes = await request(app).post("/api/session").send({ name: "Eva" });

  const answerRes = await request(app)
    .post("/api/answer")
    .send({ token: sessionRes.body.token, questionId: 1, answer: "3" });

  assert.equal(answerRes.status, 400);
  assert.match(answerRes.body.error, /1, x eller 2/);
});

test("leaderboard excludes players until they submit", async () => {
  const app = createApp({ dbPath: makeDbPath() });

  const p1 = await request(app).post("/api/session").send({ name: "Anna" });
  await request(app).post("/api/answer").send({ token: p1.body.token, questionId: 1, answer: "x" });

  const boardRes = await request(app).get("/api/leaderboard");
  assert.equal(boardRes.status, 200);
  assert.equal(boardRes.body.rows.length, 0);
});

test("submitted players appear and leaderboard sorts by score then answered count", async () => {
  const app = createApp({ dbPath: makeDbPath() });

  const p1 = await request(app).post("/api/session").send({ name: "Anna" });
  const p2 = await request(app).post("/api/session").send({ name: "Bertil" });

  await request(app).post("/api/answer").send({ token: p1.body.token, questionId: 1, answer: "x" });
  await request(app).post("/api/answer").send({ token: p2.body.token, questionId: 1, answer: "x" });
  await request(app).post("/api/answer").send({ token: p2.body.token, questionId: 2, answer: "x" });

  await request(app).post("/api/tiebreaker").send({ token: p1.body.token, answer: 11111 });
  await request(app).post("/api/tiebreaker").send({ token: p2.body.token, answer: 22222 });

  await request(app).post("/api/submit").send({ token: p1.body.token });
  await request(app).post("/api/submit").send({ token: p2.body.token });

  const boardRes = await request(app).get("/api/leaderboard");
  assert.equal(boardRes.status, 200);
  assert.equal(boardRes.body.rows[0].name, "Bertil");
  assert.equal(boardRes.body.rows[0].score, 1);
});

test("submit marks player as submitted in profile", async () => {
  const app = createApp({ dbPath: makeDbPath() });

  const sessionRes = await request(app).post("/api/session").send({ name: "Moa" });
  await request(app).post("/api/tiebreaker").send({ token: sessionRes.body.token, answer: 12345 });
  const submitRes = await request(app).post("/api/submit").send({ token: sessionRes.body.token });
  assert.equal(submitRes.status, 200);

  const meRes = await request(app).get(`/api/me?token=${sessionRes.body.token}`);
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.submitted, true);
});

test("rejects non-numeric utslagsfraga answer", async () => {
  const app = createApp({ dbPath: makeDbPath() });

  const sessionRes = await request(app).post("/api/session").send({ name: "Olle" });
  const tieRes = await request(app)
    .post("/api/tiebreaker")
    .send({ token: sessionRes.body.token, answer: "tolv" });

  assert.equal(tieRes.status, 400);
  assert.match(tieRes.body.error, /nummer|tal|siffra/i);
});

test("submit requires utslagsfraga answer and leaderboard includes it", async () => {
  const app = createApp({ dbPath: makeDbPath() });

  const sessionRes = await request(app).post("/api/session").send({ name: "Lisa" });

  const earlySubmit = await request(app).post("/api/submit").send({ token: sessionRes.body.token });
  assert.equal(earlySubmit.status, 400);

  const tieRes = await request(app)
    .post("/api/tiebreaker")
    .send({ token: sessionRes.body.token, answer: 24680 });
  assert.equal(tieRes.status, 200);

  const submitRes = await request(app).post("/api/submit").send({ token: sessionRes.body.token });
  assert.equal(submitRes.status, 200);

  const boardRes = await request(app).get("/api/leaderboard");
  assert.equal(boardRes.status, 200);
  assert.equal(boardRes.body.rows[0].tieBreakerDelta, 18315);
});

test("leaderboard breaks ties using smallest utslags-delta", async () => {
  const app = createApp({ dbPath: makeDbPath() });

  const p1 = await request(app).post("/api/session").send({ name: "Klara" });
  const p2 = await request(app).post("/api/session").send({ name: "Nina" });

  await request(app).post("/api/answer").send({ token: p1.body.token, questionId: 1, answer: "x" });
  await request(app).post("/api/answer").send({ token: p2.body.token, questionId: 1, answer: "x" });

  await request(app).post("/api/tiebreaker").send({ token: p1.body.token, answer: 7000 });
  await request(app).post("/api/tiebreaker").send({ token: p2.body.token, answer: 6360 });

  await request(app).post("/api/submit").send({ token: p1.body.token });
  await request(app).post("/api/submit").send({ token: p2.body.token });

  const boardRes = await request(app).get("/api/leaderboard");
  assert.equal(boardRes.status, 200);
  assert.equal(boardRes.body.rows[0].name, "Nina");
  assert.equal(boardRes.body.rows[0].tieBreakerDelta, 5);
});
