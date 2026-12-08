const ANSWER_PROPERTY = "wordleAnswer";
const CALLBACK = /^__wordleAnswer_[0-9a-f]{32}$/;

function doGet(e) {
  const callback = e.parameter.callback;
  if (callback !== undefined && !CALLBACK.test(callback)) {
    return ContentService.createTextOutput('{"error":"Invalid callback"}')
      .setMimeType(ContentService.MimeType.JSON);
  }

  let answer;
  try {
    answer = refreshWordle();
  } catch (error) {
    console.error(error);
    answer = { error: "Wordle answer unavailable" };
  }

  const json = JSON.stringify(answer);
  return callback
    ? ContentService.createTextOutput(`${callback}(${json});`).setMimeType(ContentService.MimeType.JAVASCRIPT)
    : ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function refreshWordle() {
  const properties = PropertiesService.getScriptProperties();
  const savedAnswer = day => {
    const answer = JSON.parse(properties.getProperty(ANSWER_PROPERTY));
    return answer && answer.date === day ? answer : null;
  };
  const wordleDate = () => new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const cached = savedAnswer(wordleDate());
  if (cached) return cached;

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const day = wordleDate();
    const existing = savedAnswer(day);
    if (existing) return existing;

    const response = UrlFetchApp.fetch(`https://www.nytimes.com/svc/wordle/v2/${day}.json`, {
      muteHttpExceptions: true,
    });
    const status = response.getResponseCode();
    if (status !== 200) throw new Error(`NYT Wordle returned HTTP ${status} for ${day}.`);
    const puzzle = JSON.parse(response.getContentText());
    if (!puzzle || puzzle.print_date !== day || !Number.isInteger(puzzle.days_since_launch)
        || typeof puzzle.solution !== "string" || !/^[a-z]{5}$/i.test(puzzle.solution)) {
      throw new Error(`NYT Wordle returned an unexpected response for ${day}.`);
    }

    const answer = { date: day, number: puzzle.days_since_launch, solution: puzzle.solution.toUpperCase() };
    properties.setProperty(ANSWER_PROPERTY, JSON.stringify(answer));
    return answer;
  } finally {
    lock.releaseLock();
  }
}

function installWordleSchedule() {
  const handler = "refreshWordle";
  if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === handler)) {
    ScriptApp.newTrigger(handler).timeBased().everyHours(1).create();
  }
}
