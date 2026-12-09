async function loadWordleAnswer(date, appsScriptURL, fallbackURL) {
  async function requestAnswer(url) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(url, {
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Wordle answer unavailable");
      const answer = await response.json();
      if (answer?.date !== date || !Number.isInteger(answer.number)
          || typeof answer.solution !== "string" || !/^[A-Z]{5}$/.test(answer.solution)) {
        throw new Error("Wordle answer unavailable for this date");
      }
      return answer;
    } finally {
      clearTimeout(timeout);
    }
  }

  if (appsScriptURL) {
    try {
      const url = new URL(appsScriptURL);
      if (url.origin !== "https://script.google.com" || !/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname)) {
        throw new Error("Invalid Apps Script deployment URL");
      }
      return await requestAnswer(url);
    } catch {
      // Use the GitHub Pages file if it contains today's answer.
    }
  }

  return requestAnswer(fallbackURL);
}
