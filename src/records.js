/** Per-circuit personal bests. Storage is optional (private browsing may deny access). */
export const RECORD_PREFIX = 'f1-26:best-lap:v1:';

export function bestLapKey(circuitId) {
  return RECORD_PREFIX + String(circuitId).replace(/[^a-z0-9-]/gi, '').toLowerCase();
}

export function readBestLap(circuitId, storage) {
  try {
    const target = storage === undefined ? globalThis.localStorage : storage;
    const raw = target?.getItem(bestLapKey(circuitId));
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 && value < 3600 ? value : null;
  } catch {
    return null;
  }
}

/** Returns true only when the lap was valid and improves the stored record. */
export function saveBestLap(circuitId, seconds, storage) {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds >= 3600) return false;
  const previous = readBestLap(circuitId, storage);
  if (previous !== null && seconds >= previous) return false;
  try {
    const target = storage === undefined ? globalThis.localStorage : storage;
    if (!target) return false;
    target.setItem(bestLapKey(circuitId), String(seconds));
    return true;
  } catch {
    return false;
  }
}
