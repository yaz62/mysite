(() => {
  const result = document.querySelector("#wordle-health-result");
  const checked = document.querySelector("#wordle-health-time");
  const retry = document.querySelector("#wordle-health-retry");
  const testFailure = new URLSearchParams(location.search).get("test") === "fail";

  async function check() {
    if (retry.disabled) return;
    retry.disabled = true;
    result.dataset.state = "pending";
    result.textContent = "Checking the connection…";
    const start = performance.now();
    const day = new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);
    try {
      const answer = await requestAppsScriptWordleAnswer(testFailure ? "2000-01-01" : day, result.dataset.appsScriptUrl);
      const elapsed = Math.round(performance.now() - start);
      result.textContent = `Pass. Puzzle #${answer.number} for ${answer.date} (UTC+14) received in ${elapsed} ms.`;
      result.dataset.state = "pass";
    } catch (error) {
      result.textContent = `${testFailure ? "Simulated failure" : "Fail"}. ${error.message}`;
      result.dataset.state = "fail";
    } finally {
      const now = new Date();
      checked.dateTime = now.toISOString();
      checked.textContent = now.toLocaleString();
      retry.disabled = false;
    }
  }

  retry.addEventListener("click", check);
  check();
  setInterval(check, 5 * 60 * 1000);
})();
