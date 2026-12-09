async function requestWordleAnswer(date, url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    let response;
    try {
      response = await fetch(url, {
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) throw error;
      throw new Error("The browser could not read the response. The request may have been blocked or the connection failed.");
    }
    if (!response.ok) throw new Error(`The server returned HTTP ${response.status}.`);
    let answer;
    try {
      answer = await response.json();
    } catch (error) {
      if (controller.signal.aborted) throw error;
      throw new Error("The server did not return valid JSON.");
    }
    if (typeof answer?.date !== "string" || !Number.isInteger(answer.number)
        || typeof answer.solution !== "string" || !/^[A-Z]{5}$/.test(answer.solution)) {
      throw new Error("The JSON did not contain a valid puzzle.");
    }
    if (answer.date !== date) throw new Error(`The puzzle date did not match ${date} (UTC+14).`);
    return answer;
  } catch (error) {
    if (controller.signal.aborted) throw new Error("The request timed out after 10 seconds.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function requestAppsScriptWordleAnswer(date, endpoint) {
  if (!endpoint) throw new Error("The Google Apps Script URL is missing.");
  const url = new URL(endpoint);
  if (url.origin !== "https://script.google.com" || !/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname)) {
    throw new Error("The Google Apps Script URL is invalid.");
  }
  return requestWordleAnswer(date, url);
}

async function loadWordleAnswer(date, appsScriptURL, fallbackURL) {
  if (appsScriptURL) {
    try {
      return await requestAppsScriptWordleAnswer(date, appsScriptURL);
    } catch {
      // Use the GitHub Pages file if it contains today's answer.
    }
  }

  return requestWordleAnswer(date, fallbackURL);
}
