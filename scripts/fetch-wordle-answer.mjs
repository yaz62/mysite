import { mkdir, writeFile } from "node:fs/promises";

const date = new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);
const response = await fetch(`https://www.nytimes.com/svc/wordle/v2/${date}.json`, {
  signal: AbortSignal.timeout(10_000),
});
if (!response.ok) {
  throw new Error(`NYT Wordle returned HTTP ${response.status} for ${date}.`);
}

const puzzle = await response.json();
if (puzzle.print_date !== date || !Number.isInteger(puzzle.days_since_launch)
    || typeof puzzle.solution !== "string" || !/^[a-z]{5}$/i.test(puzzle.solution)) {
  throw new Error(`NYT Wordle returned an unexpected response for ${date}.`);
}

const answer = {
  date,
  number: puzzle.days_since_launch,
  solution: puzzle.solution.toUpperCase(),
};
await mkdir("public/wordle-answer", { recursive: true });
await writeFile("public/wordle-answer/today.json", JSON.stringify(answer) + "\n");
if (!process.argv.includes("--quiet")) {
  console.log(`#${answer.number} · ${answer.date} · ${answer.solution}`);
}
