const bodyEl = document.getElementById("leaderboardBody");
const keyStatusEl = document.getElementById("keyStatus");
const toggleDeltaBtn = document.getElementById("toggleDeltaBtn");
let showDelta = false;

function renderRows(rows) {
  bodyEl.innerHTML = "";
  for (const row of rows) {
    const tr = document.createElement("tr");
    const deltaValue = Number.isInteger(row.tieBreakerDelta) ? row.tieBreakerDelta : "-";
    tr.innerHTML = `
      <td>${row.rank}</td>
      <td>${row.name}</td>
      <td>${row.score}</td>
      <td>${row.answeredCount}</td>
      <td>${showDelta ? deltaValue : "-"}</td>
    `;
    bodyEl.appendChild(tr);
  }
}

async function loadLeaderboard() {
  const response = await fetch("/api/leaderboard");
  const payload = await response.json();

  keyStatusEl.textContent = payload.hasAnswerKey
    ? "Endast inlämnade svar visas. Delta till utslagsfrågan kan visas med knappen."
    : "Endast inlämnade svar visas. Ingen svarsmall satt ännu, poängen är 0 tills correctOption fylls i servern.";

  renderRows(payload.rows);
}

toggleDeltaBtn.addEventListener("click", async () => {
  showDelta = !showDelta;
  toggleDeltaBtn.textContent = showDelta ? "Dölj delta" : "Visa delta";
  await loadLeaderboard();
});

(async function init() {
  await loadLeaderboard();
  setInterval(loadLeaderboard, 5000);
})();
