(() => {
  const game = document.querySelector("[data-game]");
  const puzzle = document.querySelector("#df-puzzle");
  const archive = document.querySelector("#df-archive");
  const date = document.querySelector("#df-date");
  const form = document.querySelector("#df-guess");
  const input = document.querySelector("#df-word");
  const submit = document.querySelector("#df-submit");
  const status = document.querySelector("#df-status");
  const history = document.querySelector("#df-history");
  const share = document.querySelector("#df-share");
  const shareText = document.querySelector("#df-share-text");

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
    exact: { symbol: "✓", label: "in place", tile: "🟩" },
    present: { symbol: "↻", label: "elsewhere", tile: "🟨" },
    absent: { symbol: "−", label: "absent", tile: "⬛" },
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

  function render() {
    const won = guesses.at(-1) === answer;
    finished = won || guesses.length === LIMIT;
    input.disabled = submit.disabled = !dictionary || finished;
    share.hidden = !finished;
    shareText.hidden = true;
    status.textContent = won ? "Solved in " + guesses.length + " of " + LIMIT + "."
      : finished ? "The word was " + answer.toUpperCase() + "."
      : guesses.length ? (LIMIT - guesses.length) + " guesses left."
      : dictionary ? "" : "Loading word list…";

    history.replaceChildren();
    for (const [row, guess] of guesses.entries()) {
      const result = score(guess, answer);
      const attempt = document.createElement("li");
      attempt.className = "df-attempt";
      const label = document.createElement("span");
      label.className = "df-attempt-number";
      label.textContent = row + 1 + ".";
      label.setAttribute("aria-hidden", "true");
      attempt.append(label);
      for (const [index, state] of result.entries()) {
        const letter = guess[index].toUpperCase();
        const marker = document.createElement("span");
        marker.className = "df-mark " + state;
        marker.setAttribute("role", "img");
        marker.setAttribute("aria-label", letter + ", " + feedback[state].label);
        const visible = document.createElement("span");
        visible.setAttribute("aria-hidden", "true");
        visible.append(letter);
        const symbol = document.createElement("span");
        symbol.className = "df-symbol";
        symbol.textContent = feedback[state].symbol;
        visible.append(symbol);
        marker.append(visible);
        attempt.append(marker);
      }
      history.append(attempt);
    }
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

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const previousDate = selectedDate;
    updateDate();
    if (!dictionary || finished || previousDate !== selectedDate) return;
    const word = input.value.trim().toLowerCase();
    if (!/^[a-z]{5}$/.test(word) || !dictionary.has(word)) {
      status.textContent = "Enter a five-letter English word.";
      input.select();
      return;
    }
    guesses.push(word);
    try {
      localStorage.setItem(storageKey(), JSON.stringify(guesses));
    } catch {
      // Keep the current round in memory if storage is blocked or full.
    }
    input.value = "";
    render();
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
    const result = guesses.at(-1) === answer ? guesses.length : "X";
    const rows = guesses.map((word) => score(word, answer).map((state) => feedback[state].tile).join(""));
    const text = ["Daily Five " + number + " " + result + "/" + LIMIT, "", ...rows].join("\n");
    if (navigator.canShare?.({ text })) {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = "Result copied.";
    } catch {
      shareText.value = text;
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
