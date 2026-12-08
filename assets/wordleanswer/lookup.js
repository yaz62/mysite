(async () => {
  const status = document.querySelector("#wordle-answer-status");
  const fallback = document.querySelector("#wordle-answer-fallback");
  const source = document.querySelector("#wordle-nyt-source");

  const date = new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);
  try {
    const response = await fetch("./today.json", {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error("Answer unavailable");
    const puzzle = await response.json();
    if (puzzle.date !== date || !Number.isInteger(puzzle.number)
        || typeof puzzle.solution !== "string" || !/^[A-Z]{5}$/.test(puzzle.solution)) {
      throw new Error("Answer unavailable for this date");
    }
    status.textContent = `#${puzzle.number} · ${date} · ${puzzle.solution}`;
  } catch {
    status.textContent = "Could not load today’s Wordle answer. Try again shortly.";
    source.href = `https://www.nytimes.com/svc/wordle/v2/${date}.json`;
    fallback.hidden = false;
  }
})();
