const tokenKey = "tipspromenad-token";

const playerTextEl = document.getElementById("playerText");
const answerListEl = document.getElementById("answerList");
const statusTextEl = document.getElementById("statusText");

function setStatus(text) {
  statusTextEl.textContent = text || "";
}

function renderAnswers(questions, answers) {
  answerListEl.innerHTML = "";

  for (const question of questions) {
    const selected = answers[String(question.id)];
    const row = document.createElement("article");
    row.className = "answer-row";

    if (selected) {
      row.innerHTML = `
        <p><strong>${question.id}. ${question.text}</strong></p>
        <p>Val: <span class="answer-choice">${selected.toUpperCase()}</span> - ${question.options[selected]}</p>
      `;
    } else {
      row.innerHTML = `
        <p><strong>${question.id}. ${question.text}</strong></p>
        <p>Val: <span class="answer-choice">Ej besvarad</span></p>
      `;
    }

    answerListEl.appendChild(row);
  }
}

function renderTieBreaker(questionText, answer) {
  const row = document.createElement("article");
  row.className = "answer-row";
  row.innerHTML = `
    <p><strong>Utslagsfråga: ${questionText}</strong></p>
    <p>Val: <span class="answer-choice">${answer === null ? "Ej besvarad" : answer}</span></p>
  `;
  answerListEl.appendChild(row);
}

(async function init() {
  const token = localStorage.getItem(tokenKey);
  if (!token) {
    setStatus("Ingen aktiv spelare hittades. Gå till startsidan först.");
    return;
  }

  try {
    const [meRes, questionsRes] = await Promise.all([
      fetch(`/api/me?token=${encodeURIComponent(token)}`),
      fetch("/api/questions")
    ]);

    if (!meRes.ok) {
      throw new Error("Kunde inte läsa spelarinformation");
    }

    const me = await meRes.json();
    const questionsPayload = await questionsRes.json();

    playerTextEl.textContent = `Spelare: ${me.name}`;
    renderAnswers(questionsPayload.questions, me.answers);
    renderTieBreaker(me.tieBreakerQuestion || questionsPayload.tieBreakerQuestion, me.tieBreakerAnswer ?? null);
    setStatus(me.submitted ? "Inlämnat" : "Inte inlämnat ännu");
  } catch (error) {
    setStatus(error.message);
  }
})();
