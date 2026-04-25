const tokenKey = "tipspromenad-token";

const startView = document.getElementById("startView");
const quizView = document.getElementById("quizView");
const startForm = document.getElementById("startForm");
const nameInput = document.getElementById("nameInput");
const statusText = document.getElementById("statusText");
const playerNameEl = document.getElementById("playerName");
const progressTextEl = document.getElementById("progressText");
const questionTitleEl = document.getElementById("questionTitle");
const answersEl = document.getElementById("answers");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const submitBtn = document.getElementById("submitBtn");

const state = {
  token: null,
  name: "",
  questions: [],
  tieBreakerQuestion: "",
  tieBreakerAnswer: null,
  answers: {},
  index: 0,
  submitted: false
};

function totalStepCount() {
  return state.questions.length + 1;
}

function isTieBreakerStep() {
  return state.index === state.questions.length;
}

function setStatus(text) {
  statusText.textContent = text || "";
}

function showStart() {
  startView.classList.remove("hidden");
  quizView.classList.add("hidden");
}

function showQuiz() {
  startView.classList.add("hidden");
  quizView.classList.remove("hidden");
}

function renderQuestion() {
  if (!state.questions.length) return;

  playerNameEl.textContent = `Spelare: ${state.name}`;

  const answeredCount = Object.keys(state.answers).length + (state.tieBreakerAnswer !== null ? 1 : 0);
  progressTextEl.textContent = `Besvarat: ${answeredCount}/${totalStepCount()}`;

  answersEl.innerHTML = "";

  if (isTieBreakerStep()) {
    questionTitleEl.textContent = `Utslagsfråga: ${state.tieBreakerQuestion}`;

    const wrapper = document.createElement("div");
    wrapper.className = "stack";

    const label = document.createElement("label");
    label.setAttribute("for", "tieBreakerInput");
    label.textContent = "Skriv ett nummer";

    const input = document.createElement("input");
    input.id = "tieBreakerInput";
    input.type = "number";
    input.inputMode = "numeric";
    input.min = "0";
    input.step = "1";
    input.disabled = state.submitted;
    input.value = state.tieBreakerAnswer !== null ? String(state.tieBreakerAnswer) : "";

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.textContent = "Spara utslagsfråga";
    saveBtn.disabled = state.submitted;
    saveBtn.addEventListener("click", async () => {
      await saveTieBreakerAnswer(input.value);
    });

    wrapper.appendChild(label);
    wrapper.appendChild(input);
    wrapper.appendChild(saveBtn);
    answersEl.appendChild(wrapper);
  } else {
    const question = state.questions[state.index];
    questionTitleEl.textContent = `${question.id}. ${question.text}`;

    ["1", "x", "2"].forEach((choice) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "answer";
      button.disabled = state.submitted;
      if (state.answers[String(question.id)] === choice) {
        button.classList.add("selected");
      }
      button.textContent = `${choice.toUpperCase()}: ${question.options[choice]}`;
      button.addEventListener("click", async () => {
        await saveAnswer(question.id, choice);
      });
      answersEl.appendChild(button);
    });
  }

  prevBtn.disabled = state.index === 0;
  nextBtn.style.display = isTieBreakerStep() ? "none" : "inline-block";
  nextBtn.disabled = state.submitted || state.index >= state.questions.length;

  submitBtn.style.display = isTieBreakerStep() ? "inline-block" : "none";
  submitBtn.disabled = state.submitted || state.tieBreakerAnswer === null;

  if (state.submitted) {
    setStatus("Du har lämnat in. Dina svar är låsta.");
  }
}

async function saveTieBreakerAnswer(rawValue) {
  const answerNumber = Number(rawValue);
  if (!Number.isInteger(answerNumber) || answerNumber < 0) {
    setStatus("Utslagsfrågan måste vara ett nummer (heltal, 0 eller högre)");
    return;
  }

  try {
    setStatus("Sparar utslagsfråga...");
    const response = await fetch("/api/tiebreaker", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: state.token, answer: answerNumber })
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || "Kunde inte spara utslagsfrågan");
    }

    state.tieBreakerAnswer = answerNumber;
    renderQuestion();
    setStatus("Utslagsfråga sparad");
  } catch (error) {
    setStatus(error.message);
  }
}

async function saveAnswer(questionId, answer) {
  try {
    setStatus("Sparar...");
    const response = await fetch("/api/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: state.token, questionId, answer })
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || "Kunde inte spara svaret");
    }

    state.answers[String(questionId)] = answer;
    renderQuestion();
    setStatus("Svar sparat");
  } catch (error) {
    setStatus(error.message);
  }
}

async function restoreWithToken(token) {
  const response = await fetch(`/api/me?token=${encodeURIComponent(token)}`);
  if (!response.ok) return false;

  const payload = await response.json();
  state.token = payload.token;
  state.name = payload.name;
  state.answers = payload.answers;
  state.tieBreakerQuestion = payload.tieBreakerQuestion || "Hur många steg gick Johanna igår 24/4?";
  state.tieBreakerAnswer = Number.isInteger(payload.tieBreakerAnswer) ? payload.tieBreakerAnswer : null;
  state.submitted = Boolean(payload.submitted);
  localStorage.setItem(tokenKey, state.token);
  if (state.submitted) {
    window.location.href = "/mina-svar.html";
    return true;
  }
  showQuiz();
  renderQuestion();
  setStatus("Progress återställd");
  return true;
}

async function loadQuestions() {
  const response = await fetch("/api/questions");
  const payload = await response.json();
  state.questions = payload.questions;
  state.tieBreakerQuestion = payload.tieBreakerQuestion || "Hur många steg gick Johanna igår 24/4?";
}

startForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = nameInput.value.trim();
  if (!name) {
    setStatus("Ange namn");
    return;
  }

  try {
    setStatus("Startar...");
    const response = await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, token: state.token })
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || "Kunde inte starta session");
    }

    state.token = payload.token;
    state.name = payload.name;
    state.answers = payload.answers;
    state.tieBreakerQuestion = payload.tieBreakerQuestion || state.tieBreakerQuestion;
    state.tieBreakerAnswer = Number.isInteger(payload.tieBreakerAnswer) ? payload.tieBreakerAnswer : null;
    state.submitted = Boolean(payload.submitted);
    localStorage.setItem(tokenKey, state.token);

    showQuiz();
    renderQuestion();
    setStatus("Session klar");
  } catch (error) {
    setStatus(error.message);
  }
});

prevBtn.addEventListener("click", () => {
  if (state.index > 0) {
    state.index -= 1;
    renderQuestion();
  }
});

nextBtn.addEventListener("click", () => {
  if (state.index < state.questions.length) {
    state.index += 1;
    renderQuestion();
  }
});

submitBtn.addEventListener("click", async () => {
  if (state.submitted) return;

  const shouldSubmit = window.confirm("Är du säker på att du vill lämna in? Du kan inte ändra svar efteråt.");
  if (!shouldSubmit) return;

  try {
    setStatus("Lämnar in...");
    const response = await fetch("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: state.token })
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || "Kunde inte lämna in");
    }

    window.location.href = "/mina-svar.html";
  } catch (error) {
    setStatus(error.message);
  }
});

(async function init() {
  try {
    await loadQuestions();
    state.token = localStorage.getItem(tokenKey);

    if (state.token) {
      const restored = await restoreWithToken(state.token);
      if (!restored) {
        localStorage.removeItem(tokenKey);
        state.token = null;
      }
    }

    if (!state.token) {
      showStart();
    }
  } catch (error) {
    setStatus("Kunde inte ladda sidan");
  }
})();
