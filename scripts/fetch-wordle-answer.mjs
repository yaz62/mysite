import { mkdir, readFile, writeFile } from "node:fs/promises";

const archivePath = "data/wordle/answers.json";
const date = new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);

async function fetchAnswer(day) {
  const response = await fetch(`https://www.nytimes.com/svc/wordle/v2/${day}.json`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`NYT Wordle returned HTTP ${response.status} for ${day}.`);
  }

  const puzzle = await response.json();
  if (puzzle?.print_date !== day || !Number.isInteger(puzzle.days_since_launch)
      || typeof puzzle.solution !== "string" || !/^[a-z]{5}$/i.test(puzzle.solution)) {
    throw new Error(`NYT Wordle returned an unexpected response for ${day}.`);
  }
  return {
    date: day,
    number: puzzle.days_since_launch,
    solution: puzzle.solution.toUpperCase(),
  };
}

const answer = await fetchAnswer(date);
await mkdir("public/wordle-answer", { recursive: true });
await writeFile("public/wordle-answer/today.json", JSON.stringify(answer) + "\n");

const saved = await readFile(archivePath, "utf8");
const archive = new Map(JSON.parse(saved).map((entry) => [entry.date, entry]));
archive.set(date, answer);

// Retry missing archive dates on later deployments.
const firstDay = [...archive.keys()].sort()[0];
for (let day = firstDay; day < date;) {
  if (!archive.has(day)) {
    try {
      archive.set(day, await fetchAnswer(day));
    } catch (error) {
      console.warn(`Could not archive Wordle for ${day}: ${error.message}`);
    }
  }
  day = new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10);
}

const ordered = [...archive.values()].sort((a, b) => a.date.localeCompare(b.date));
const updated = JSON.stringify(ordered, null, 2) + "\n";
if (updated !== saved) await writeFile(archivePath, updated);

if (!process.argv.includes("--quiet")) {
  console.log(`#${answer.number} · ${answer.date} · ${answer.solution}`);
}
