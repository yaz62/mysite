import { readFile, rename, writeFile } from "node:fs/promises";

const archiveFile = new URL("../data/connections/answers.json", import.meta.url);
const pendingFile = new URL(`../data/connections/answers.${process.pid}.tmp`, import.meta.url);
const dayMs = 86_400_000;
const firstPuzzle = Date.parse("2023-06-12");
const colors = ["Yellow", "Green", "Blue", "Purple"];
const today = new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);

async function fetchAnswer(date) {
  const response = await fetch(`https://www.nytimes.com/svc/connections/v2/${date}.json`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    throw new Error(`NYT Connections returned HTTP ${response.status} for ${date}.`);
  }

  const puzzle = await response.json();
  const categories = puzzle?.categories;
  if (puzzle?.print_date !== date || !Array.isArray(categories) || categories.length !== colors.length) {
    throw new Error(`NYT Connections returned an unexpected response for ${date}.`);
  }

  // The feed lists categories from easiest to hardest and uses an internal ID.
  const groups = categories.map((category, index) => {
    const cards = category?.cards;
    if (typeof category?.title !== "string" || !category.title.trim() ||
        !Array.isArray(cards) || cards.length !== 4) {
      throw new Error(`NYT Connections returned an incomplete group for ${date}.`);
    }
    const words = cards.map((card) => card?.content ?? card?.image_alt_text);
    if (words.some((word) => typeof word !== "string" || !word.trim())) {
      throw new Error(`NYT Connections returned an incomplete group for ${date}.`);
    }
    return { color: colors[index], difficulty: index + 1, category: category.title, words };
  });

  return { date, number: (Date.parse(date) - firstPuzzle) / dayMs + 1, groups };
}

const saved = await readFile(archiveFile, "utf8");
const archive = new Map(JSON.parse(saved).map((entry) => [entry.date, entry]));
const answer = await fetchAnswer(today);
archive.set(today, answer);

// Retry gaps on later builds, starting with the first archived puzzle.
const firstDay = [...archive.keys()].sort()[0];
for (let time = Date.parse(firstDay); time < Date.parse(today); time += dayMs) {
  const date = new Date(time).toISOString().slice(0, 10);
  if (archive.has(date)) continue;
  try {
    archive.set(date, await fetchAnswer(date));
  } catch (error) {
    console.warn(`Could not archive Connections for ${date}: ${error.message}`);
  }
}

const ordered = [...archive.values()].sort((a, b) => a.date.localeCompare(b.date));
const updated = JSON.stringify(ordered, null, 2) + "\n";
if (updated !== saved) {
  await writeFile(pendingFile, updated);
  await rename(pendingFile, archiveFile);
}

if (!process.argv.includes("--quiet")) {
  console.log(`#${answer.number} · ${answer.date}`);
  for (const group of answer.groups) {
    console.log(`${group.color} (${group.difficulty}/4) · ${group.category} · ${group.words.join(", ")}`);
  }
}
