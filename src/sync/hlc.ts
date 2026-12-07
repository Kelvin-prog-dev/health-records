/**
 * Hybrid Logical Clock.
 *
 * Phone clocks in the field are often wrong. An HLC combines the wall clock
 * with a counter so that every change gets a timestamp that:
 *  - never goes backwards on one device, and
 *  - always moves past any timestamp it has seen from another device.
 *
 * Format: "<15-digit ms>-<5-digit counter>-<deviceId>" so plain string
 * comparison gives the correct order (deviceId breaks exact ties).
 */
export type Hlc = string;

let lastMs = 0;
let counter = 0;

const pad = (n: number, width: number) => n.toString().padStart(width, '0');

export function parseHlc(hlc: Hlc) {
  const [ms, count, ...rest] = hlc.split('-');
  return { ms: Number(ms), counter: Number(count), deviceId: rest.join('-') };
}

/** Timestamp for a new local change. */
export function nextHlc(deviceId: string, now = Date.now()): Hlc {
  if (now > lastMs) {
    lastMs = now;
    counter = 0;
  } else {
    counter += 1;
  }
  return `${pad(lastMs, 15)}-${pad(counter, 5)}-${deviceId}`;
}

/** Call when a change from another device arrives, so our clock moves past it. */
export function observeHlc(remote: Hlc, now = Date.now()) {
  const r = parseHlc(remote);
  const maxMs = Math.max(lastMs, r.ms, now);
  if (maxMs === lastMs && maxMs === r.ms) counter = Math.max(counter, r.counter) + 1;
  else if (maxMs === lastMs) counter += 1;
  else if (maxMs === r.ms) counter = r.counter + 1;
  else counter = 0;
  lastMs = maxMs;
}

export function compareHlc(a: Hlc, b: Hlc) {
  return a < b ? -1 : a > b ? 1 : 0;
}
