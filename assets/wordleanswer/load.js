async function loadWordleAnswer(date, appsScriptURL, fallbackURL) {
  function validate(answer) {
    if (answer?.date !== date || !Number.isInteger(answer.number)
        || typeof answer.solution !== "string" || !/^[A-Z]{5}$/.test(answer.solution)) {
      throw new Error("Wordle answer unavailable for this date");
    }
    return answer;
  }

  if (appsScriptURL) {
    try {
      const url = new URL(appsScriptURL);
      if (url.origin !== "https://script.google.com" || !/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname)) {
        throw new Error("Invalid Apps Script deployment URL");
      }
      const callback = "__wordleAnswer_" + crypto.randomUUID().replaceAll("-", "");
      url.searchParams.set("callback", callback);
      const answer = await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        const cleanup = () => {
          clearTimeout(timeout);
          delete window[callback];
          script.remove();
        };
        const fail = () => {
          cleanup();
          reject(new Error("Apps Script lookup failed"));
        };
        const timeout = setTimeout(fail, 10_000);
        window[callback] = data => {
          cleanup();
          resolve(data);
        };
        script.onload = fail;
        script.onerror = fail;
        script.src = url.href;
        document.head.append(script);
      });
      return validate(answer);
    } catch {
      // Use the GitHub Pages file if it contains today's answer.
    }
  }

  const response = await fetch(fallbackURL, {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Wordle answer unavailable");
  return validate(await response.json());
}
