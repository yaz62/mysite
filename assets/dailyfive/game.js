(() => {
  const game = document.querySelector("[data-game]");
  const puzzle = document.querySelector("#df-puzzle");
  const dailyButton = document.querySelector("#df-daily");
  const nytArchiveButton = document.querySelector("#df-nyt-archive");
  const nytArchiveControls = document.querySelector("#df-nyt-archive-controls");
  const nytPuzzle = document.querySelector("#df-nyt-puzzle");
  const practiceButton = document.querySelector("#df-practice");
  const practiceControls = document.querySelector("#df-practice-controls");
  const newPractice = document.querySelector("#df-new-practice");
  const retry = document.querySelector("#df-daily-retry");
  const archive = document.querySelector("#df-archive");
  const date = document.querySelector("#df-date");
  const form = document.querySelector("#df-guess");
  const entry = document.querySelector("#df-entry");
  const currentRow = document.querySelector("#df-current");
  const currentTiles = currentRow.querySelectorAll(".df-tile");
  const input = document.querySelector("#df-word");
  const keyboard = document.querySelector("#df-keyboard");
  const letterKeys = keyboard.querySelectorAll("[data-key]:not(.df-key-action)");
  const status = document.querySelector("#df-status");
  const history = document.querySelector("#df-history");
  const remainingRows = document.querySelector("#df-remaining");
  const resultPanel = document.querySelector("#df-result");
  const share = document.querySelector("#df-share");
  const shareText = document.querySelector("#df-share-text");
  const shareStatus = document.querySelector("#df-share-status");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const START = "2026-11-01";
  const DAY = 86_400_000;
  const OFFSET = 14 * 3_600_000; // Kiritimati observes UTC+14 year-round.
  const LIMIT = 6;
  // Keep this sequence stable for the original puzzle archive.
  const answers = `
    flint grove ember plume basin chalk maple frost grain ridge
    orbit weave lemon birch piano crane linen storm slate coral
    brick pearl steam brush mango draft thorn honey prism blaze
    creek cedar shelf river quest charm ocean plant cloud frame
    grape stone blush twine quilt vault paint shore ivory toast
    sugar olive melon sharp grass wrist spice spark glade track
    glide smile hinge salve peach feast light flute crown yeast
    crisp shell stout heart bloom trail float steep amber chime
    patch sheep thyme badge angle apple clean space apron bread
    flour knead saucy berry cider roast fudge clove basil acorn
    aspen beech briar daisy hazel larch lilac lotus lupin mossy
    petal shrub sprig stalk straw tulip wheat zebra lemur otter
    gecko finch heron robin raven stork whale squid perch trout
    quail viper tiger bison koala moose horse dingo snail conch
    prawn skunk sloth mouse goose eider adder boxer pouch clasp
    crate globe glass latch lever panel plait plank plate prong
    screw shack spade spool spike stake stamp stein stool strap
    table timer tongs torch towel truss valve wharf canoe kayak
    cabin ferry train truck wagon scarf shirt dress skirt cloak
    denim drape glove suede satin nylon gauze blend check pleat
    print fiber brisk clear humid moist puffy rainy sleet snowy
    sunny swish windy vapor sandy loamy misty muddy rocky silty
    fjord loess gorge delta knoll swamp marsh beach field heath
    copse vista butte bluff bower azure black brown green ochre
    umber sepia white mauve beige color shade rouge cream glaze
    gloss faded vivid faint muted bleat chirp clack clang clink
    croak laugh pitch pulse quiet rumba salsa samba tempo trill
    thump voice waltz whine brass cello chord music organ verse
    choir
  `.trim().split(/\s+/);
  const feedback = {
    exact: { label: "in place", tile: "🟩", priority: 3 },
    present: { label: "elsewhere", tile: "🟨", priority: 2 },
    absent: { label: "absent", tile: "⬛", priority: 1 },
  };
  const PRACTICE_KEY = "daily-five:practice";
  const nytArchive = new Map((JSON.parse(nytArchiveControls.dataset.puzzles) ?? [])
    .map((puzzle) => [puzzle.date, puzzle]));
  let round;
  let dailyRound;
  let practiceRound;
  let dictionary;
  let dictionaryFailed = false;
  let finished = false;
  let archiveOptionsDay;
  let lastNytArchiveDay;

  const today = () => new Date(Date.now() + OFFSET).toISOString().slice(0, 10);
  const puzzleNumber = (day) => (Date.parse(day) - Date.parse(START)) / DAY + 1;
  const validDate = (day) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? "") || day < START || day > today()) return false;
    const parsed = new Date(day);
    return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === day;
  };

  function readSaved(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function restoreGuesses(saved, answer) {
    if (!Array.isArray(saved) || saved.length > LIMIT
        || !saved.every((word) => typeof word === "string" && /^[a-z]{5}$/.test(word))) return [];
    const win = saved.indexOf(answer);
    return win < 0 ? saved : saved.slice(0, win + 1);
  }

  function saveRound() {
    const { key, answer, guesses } = round;
    try {
      const saved = round.kind === "archive" ? guesses : { answer, guesses };
      localStorage.setItem(key, JSON.stringify(saved));
    } catch {
      // Keep the current round in memory if storage is blocked or full.
    }
  }

  function score(guess, target) {
    const remaining = [...target];
    const result = [...guess].map((letter, index) => {
      if (letter !== target[index]) return "absent";
      remaining[index] = null;
      return "exact";
    });
    for (const [index, letter] of [...guess].entries()) {
      if (result[index] === "exact") continue;
      const match = remaining.indexOf(letter);
      if (match < 0) continue;
      result[index] = "present";
      remaining[match] = null;
    }
    return result;
  }

  function renderEntry() {
    const letters = input.value.toUpperCase();
    currentTiles.forEach((tile, index) => {
      tile.textContent = letters[index] ?? "";
      tile.classList.toggle("filled", index < letters.length);
    });
  }

  function createRow(guess) {
    const row = document.createElement(guess ? "li" : "div");
    row.className = "df-row";
    const result = guess ? score(guess, round.answer) : [];

    currentTiles.forEach((_, index) => {
      const tile = document.createElement("span");
      tile.className = "df-tile";
      const state = result[index];
      if (state) {
        const letter = guess[index].toUpperCase();
        tile.classList.add(state);
        tile.setAttribute("role", "img");
        tile.setAttribute("aria-label", letter + ", " + feedback[state].label);
        tile.textContent = letter;
      }
      row.append(tile);
    });
    return row;
  }

  function renderKeyboard() {
    const { answer, guesses } = round;
    const bestFeedback = new Map();
    for (const guess of guesses) {
      score(guess, answer).forEach((state, index) => {
        const letter = guess[index];
        const previous = bestFeedback.get(letter);
        if (!previous || feedback[state].priority > feedback[previous].priority) {
          bestFeedback.set(letter, state);
        }
      });
    }
    for (const key of letterKeys) {
      const state = bestFeedback.get(key.dataset.key);
      if (state) {
        key.dataset.feedback = state;
        key.setAttribute("aria-label", key.textContent + ", " + feedback[state].label);
      } else {
        delete key.dataset.feedback;
        key.removeAttribute("aria-label");
      }
    }
  }

  function render(revealGuess = false) {
    const { answer, guesses, unavailable } = round;
    const won = Boolean(answer) && guesses.at(-1) === answer;
    finished = won || guesses.length === LIMIT;
    input.disabled = keyboard.disabled = !answer || !dictionary || finished;
    entry.hidden = finished;
    resultPanel.hidden = !finished;
    retry.hidden = !unavailable;
    shareStatus.textContent = "";
    shareText.hidden = true;
    shareText.value = "";
    status.textContent = won ? "Solved in " + guesses.length + " of " + LIMIT + "."
      : finished ? "The word was " + answer.toUpperCase() + "."
      : unavailable ? "Could not load today’s Wordle answer. Try again shortly."
      : round.kind === "nyt-archive" && !answer ? "No past NYT puzzles are available yet."
      : !answer ? "Loading today’s puzzle…"
      : dictionaryFailed ? "Could not load the word list. Reload to try again."
      : !dictionary ? "Loading word list…"
      : guesses.length ? (LIMIT - guesses.length) + " guesses left." : "";

    if (revealGuess) {
      const row = createRow(guesses.at(-1));
      if (!reducedMotion.matches) row.classList.add("df-reveal");
      history.append(row);
    } else {
      history.replaceChildren(...guesses.map(createRow));
    }
    const blankCount = LIMIT - guesses.length - (finished ? 0 : 1);
    remainingRows.replaceChildren(...Array.from({ length: blankCount }, () => createRow()));
    renderEntry();
    renderKeyboard();
  }

  function activate(nextRound) {
    round = nextRound;
    const daily = round.kind === "daily";
    const nyt = round.kind === "nyt-archive";
    dailyButton.setAttribute("aria-pressed", daily);
    nytArchiveButton.setAttribute("aria-pressed", nyt);
    practiceButton.setAttribute("aria-pressed", !daily && !nyt);
    nytArchiveControls.hidden = !nyt;
    practiceControls.hidden = daily || nyt;
    date.min = START;
    date.max = today();
    input.value = "";
    puzzle.textContent = round.label;
    render();
  }

  async function openDaily() {
    const day = today();
    if (dailyRound?.day === day && dailyRound.answer) {
      activate(dailyRound);
      return;
    }
    const nextRound = {
      kind: "daily", day, key: "daily-five:wordle:" + day, label: day, guesses: [],
    };
    activate(nextRound);
    try {
      const data = await loadWordleAnswer(day, game.dataset.appsScriptUrl, game.dataset.dailyAnswer);
      if (round !== nextRound) return;
      const answer = data.solution.toLowerCase();
      const saved = readSaved(nextRound.key);
      nextRound.answer = answer;
      nextRound.guesses = saved?.answer === answer ? restoreGuesses(saved.guesses, answer) : [];
      nextRound.number = data.number;
      nextRound.label = "#" + nextRound.number + " · " + day;
      dailyRound = nextRound;
    } catch {
      if (round !== nextRound) return;
      nextRound.unavailable = true;
    }
    puzzle.textContent = nextRound.label;
    render();
  }

  function openPractice(fresh = false) {
    const saved = practiceRound ?? readSaved(PRACTICE_KEY);
    let answer = saved?.answer;
    let guesses = [];
    if (fresh || !answers.includes(answer)) {
      const previous = round?.answer ?? answer;
      const choices = answers.filter((word) => word !== previous);
      answer = choices[Math.floor(Math.random() * choices.length)];
    } else {
      guesses = restoreGuesses(saved.guesses, answer);
    }
    practiceRound = {
      kind: "practice", key: PRACTICE_KEY, label: "Practice puzzle", answer, guesses,
    };
    date.value = "";
    activate(practiceRound);
    saveRound();
  }

  function openArchive(day) {
    const number = puzzleNumber(day);
    const answer = answers[(number - 1) % answers.length];
    const key = "daily-five:" + day;
    activate({
      kind: "archive", key, label: "Original #" + number + " · " + day, answer,
      guesses: restoreGuesses(readSaved(key), answer),
    });
    date.value = day;
  }

  function updateNytOptions(day) {
    if (archiveOptionsDay === day) return;
    archiveOptionsDay = day;
    const selected = nytPuzzle.value;
    const options = [...nytArchive.values()]
      .filter((puzzle) => puzzle.date < day)
      .map((puzzle) => new Option("#" + puzzle.number + " · " + puzzle.date, puzzle.date));
    nytPuzzle.replaceChildren(...options);
    nytPuzzle.disabled = options.length === 0;
    nytArchiveControls.querySelector('button[type="submit"]').disabled = nytPuzzle.disabled;
    if (options.some((option) => option.value === selected)) nytPuzzle.value = selected;
  }

  function openNytArchive(day) {
    const currentDay = today();
    updateNytOptions(currentDay);
    const selectedDay = day < currentDay && nytArchive.has(day) ? day : nytPuzzle.value;
    const selected = nytArchive.get(selectedDay);
    lastNytArchiveDay = selected?.date;
    updateLocation("archive", lastNytArchiveDay);
    if (!selected) {
      activate({ kind: "nyt-archive", label: "", guesses: [] });
      return;
    }

    const answer = selected.solution.toLowerCase();
    const key = "daily-five:nyt-archive:" + selected.date;
    const saved = readSaved(key);
    nytPuzzle.value = selected.date;
    activate({
      kind: "nyt-archive", key, answer, number: selected.number,
      label: "#" + selected.number + " · " + selected.date,
      guesses: saved?.answer === answer ? restoreGuesses(saved.guesses, answer) : [],
    });
  }

  function updateLocation(mode, day) {
    const url = new URL(window.location.href);
    url.searchParams.delete("mode");
    url.searchParams.delete("date");
    if (mode !== "daily") url.searchParams.set("mode", mode);
    if (day) url.searchParams.set("date", day);
    window.history.replaceState(null, "", url);
  }

  function updateDate() {
    const day = today();
    date.max = day;
    if (round.kind === "daily" && round.day !== day) openDaily();
    if (round.kind === "nyt-archive" && archiveOptionsDay !== day) {
      if (round.answer) updateNytOptions(day);
      else openNytArchive();
    }
  }

  input.addEventListener("input", () => {
    const value = input.value.replace(/[^a-z]/gi, "").slice(0, currentTiles.length);
    if (input.value !== value) input.value = value;
    renderEntry();
  });

  keyboard.addEventListener("click", (event) => {
    const key = event.target.closest("button[data-key]");
    if (!key || input.disabled) return;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    if (key.dataset.key === "backspace") {
      const from = start === end ? Math.max(0, start - 1) : start;
      input.setRangeText("", from, end, "end");
    } else if (input.value.length - (end - start) < currentTiles.length) {
      input.setRangeText(key.dataset.key, start, end, "end");
    }
    renderEntry();
    if (event.detail > 0) input.focus({ preventScroll: true });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const previousRound = round;
    updateDate();
    if (previousRound !== round || input.disabled) return;
    const word = input.value.trim().toLowerCase();
    if (!dictionary.has(word) && word !== round.answer) {
      status.textContent = "Enter a five-letter English word.";
      input.focus({ preventScroll: true });
      input.setSelectionRange(input.value.length, input.value.length);
      if (!reducedMotion.matches) {
        currentRow.getAnimations().forEach((animation) => animation.cancel());
        currentRow.animate(
          ["0", "-.6rem", ".6rem", "-.3rem", ".3rem", "0"].map((offset) => ({
            transform: "translateX(" + offset + ")",
          })),
          { duration: 320, easing: "ease-out" },
        );
      }
      return;
    }
    round.guesses.push(word);
    saveRound();
    input.value = "";
    render(true);
    if (!finished) input.focus({ preventScroll: true });
  });

  dailyButton.addEventListener("click", () => {
    if (round.kind === "daily") return;
    updateLocation("daily");
    openDaily();
  });
  nytArchiveButton.addEventListener("click", () => {
    if (round.kind !== "nyt-archive") openNytArchive(lastNytArchiveDay);
  });
  nytArchiveControls.addEventListener("submit", (event) => {
    event.preventDefault();
    if (nytPuzzle.value) openNytArchive(nytPuzzle.value);
  });
  practiceButton.addEventListener("click", () => {
    if (round.kind === "practice" || round.kind === "archive") return;
    updateLocation("practice");
    openPractice();
  });
  newPractice.addEventListener("click", () => {
    updateLocation("practice");
    openPractice(true);
  });
  retry.addEventListener("click", openDaily);

  archive.addEventListener("submit", (event) => {
    event.preventDefault();
    const day = date.value;
    if (!validDate(day)) return;
    updateLocation("practice", day);
    openArchive(day);
  });

  share.addEventListener("click", async () => {
    const sharedRound = round;
    const { answer, guesses, kind, label, number } = sharedRound;
    const result = guesses.at(-1) === answer ? guesses.length : "X";
    const rows = guesses.map((word) => score(word, answer).map((state) => feedback[state].tile).join(""));
    const title = kind === "practice" ? "Wordle Practice"
      : kind === "archive" ? "Wordle Practice · " + label : "Wordle #" + number.toLocaleString("en-US");
    const lines = [title + " " + result + "/" + LIMIT, "", ...rows];
    const text = lines.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      if (sharedRound !== round) return;
      shareText.hidden = true;
      shareStatus.textContent = "Result copied to your clipboard. Paste it into a message or post to share.";
    } catch {
      if (sharedRound !== round) return;
      shareStatus.textContent = "Copy the selected result, then paste it where you want to share it.";
      shareText.value = text;
      shareText.rows = lines.length;
      shareText.hidden = false;
      shareText.focus();
      shareText.select();
    }
  });

  const params = new URLSearchParams(window.location.search);
  const archiveDay = params.get("date");
  if (params.get("mode") === "archive") openNytArchive(archiveDay);
  else if (validDate(archiveDay)) openArchive(archiveDay);
  else if (params.get("mode") === "practice") openPractice();
  else openDaily();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateDate();
  });
  window.setInterval(updateDate, 30_000);

  fetch(game.dataset.dictionary)
    .then((response) => {
      if (!response.ok) throw new Error("Could not load dictionary");
      return response.text();
    })
    .then((words) => {
      dictionary = new Set([...words.matchAll(/^[a-z]{5}$/gm)].map((match) => match[0]).concat(answers));
      render();
    })
    .catch(() => {
      dictionaryFailed = true;
      render();
    });
})();
