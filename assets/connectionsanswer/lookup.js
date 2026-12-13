const answer = document.querySelector("#connections-answer");
const status = document.querySelector("#connections-answer-status");
const today = new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);

if (answer?.dataset.date === today) {
  status.textContent = `#${answer.dataset.number} · ${today} · Kiritimati (UTC+14)`;
  answer.hidden = false;
}
