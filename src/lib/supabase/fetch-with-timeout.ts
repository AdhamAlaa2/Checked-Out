/**
 * fetch for Supabase calls made on the server. A call that gets no answer gives
 * up after 8 seconds, and for the next 15 seconds further calls fail at once
 * instead of each waiting again: a page makes several calls in a row, and a
 * frozen database would otherwise hold every page for a minute or more.
 */
const TIMEOUT_MS = 8_000;
const COOL_OFF_MS = 15_000;
let downUntil = 0;

export const fetchWithTimeout: typeof fetch = async (input, init) => {
  if (Date.now() < downUntil) throw new Error("Database unreachable (recent timeout); not retrying yet");
  try {
    return await fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") downUntil = Date.now() + COOL_OFF_MS;
    throw err;
  }
};
