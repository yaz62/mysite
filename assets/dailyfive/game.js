(() => {
  const game = document.querySelector("[data-game]");
  const puzzle = document.querySelector("#df-puzzle");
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
  // Keep this sequence stable so old dates retain the same answers.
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
  let currentDate;
  let selectedDate;
  let number;
  let answer;
  let guesses = [];
  let dictionary;
  let finished = false;

  const today = () => new Date(Date.now() + OFFSET).toISOString().slice(0, 10);
  const puzzleNumber = (day) => (Date.parse(day) - Date.parse(START)) / DAY + 1;
  const validDate = (day) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? "") || day < START || day > currentDate) return false;
    const parsed = new Date(day);
    return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === day;
  };
  const storageKey = () => "daily-five:" + selectedDate;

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
    const result = guess ? score(guess, answer) : [];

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
    const won = guesses.at(-1) === answer;
    finished = won || guesses.length === LIMIT;
    input.disabled = keyboard.disabled = !dictionary || finished;
    entry.hidden = finished;
    resultPanel.hidden = !finished;
    shareStatus.textContent = "";
    shareText.hidden = true;
    shareText.value = "";
    status.textContent = won ? "Solved in " + guesses.length + " of " + LIMIT + "."
      : finished ? "The word was " + answer.toUpperCase() + "."
      : guesses.length ? (LIMIT - guesses.length) + " guesses left."
      : dictionary ? "" : "Loading word list…";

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

  function openPuzzle(day) {
    currentDate = today();
    selectedDate = validDate(day) ? day : currentDate;
    number = puzzleNumber(selectedDate);
    answer = answers[(number - 1) % answers.length];
    date.min = START;
    date.max = currentDate;
    date.value = selectedDate;
    input.value = "";
    puzzle.textContent = "#" + number + " · " + selectedDate;
    guesses = [];
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey()));
      if (Array.isArray(saved) && saved.length <= LIMIT && saved.every((word) => /^[a-z]{5}$/.test(word))) {
        const win = saved.indexOf(answer);
        guesses = win < 0 ? saved : saved.slice(0, win + 1);
      }
    } catch {
      // The current puzzle remains playable with storage disabled.
    }
    render();
  }

  function updateDate() {
    if (currentDate === today()) return;
    const activeArchiveDate = selectedDate === currentDate ? null : selectedDate;
    openPuzzle(activeArchiveDate);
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
    const previousDate = selectedDate;
    updateDate();
    if (!dictionary || finished || previousDate !== selectedDate) return;
    const word = input.value.trim().toLowerCase();
    if (!/^[a-z]{5}$/.test(word) || !dictionary.has(word)) {
      status.textContent = "Enter a five-letter English word.";
      input.focus({ preventScroll: true });
      input.select();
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
    guesses.push(word);
    try {
      localStorage.setItem(storageKey(), JSON.stringify(guesses));
    } catch {
      // Keep the current round in memory if storage is blocked or full.
    }
    input.value = "";
    render(true);
    if (!finished) input.focus({ preventScroll: true });
  });

  archive.addEventListener("submit", (event) => {
    event.preventDefault();
    const day = date.value;
    if (!validDate(day)) return;
    const url = new URL(window.location.href);
    if (day === currentDate) url.searchParams.delete("date");
    else url.searchParams.set("date", day);
    window.history.replaceState(null, "", url);
    openPuzzle(day);
  });

  share.addEventListener("click", async () => {
    const sharedDate = selectedDate;
    const result = guesses.at(-1) === answer ? guesses.length : "X";
    const rows = guesses.map((word) => score(word, answer).map((state) => feedback[state].tile).join(""));
    const lines = ["Daily Five " + number + " " + result + "/" + LIMIT, "", ...rows];
    const text = lines.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      if (sharedDate !== selectedDate) return;
      shareText.hidden = true;
      shareStatus.textContent = "Result copied to your clipboard. Paste it into a message or post to share.";
    } catch {
      if (sharedDate !== selectedDate) return;
      shareStatus.textContent = "Copy the selected result, then paste it where you want to share it.";
      shareText.value = text;
      shareText.rows = lines.length;
      shareText.hidden = false;
      shareText.focus();
      shareText.select();
    }
  });

  openPuzzle(new URLSearchParams(window.location.search).get("date"));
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
    .catch(() => { status.textContent = "Could not load the word list. Reload to try again."; });
})();
