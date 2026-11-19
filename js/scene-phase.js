/**
 * Time-of-day scene selection. No DOM, no timers, no network — a local clock in,
 * a frame index out, so the whole cycle is covered by `node --test`.
 *
 * One frame per hour of the day: the artwork starts at 00:00 and the sun moves
 * across the sky until 23:00. The displayed frame is the one nearest to the
 * current time, so a swap lands on the half hour.
 */

export const HOURS_PER_DAY = 24;

/** Every frame in the cycle, in clock order. */
export const SCENE_FRAMES = Object.freeze(
  Array.from({ length: HOURS_PER_DAY }, (_, hour) =>
    Object.freeze({
      hour,
      src: `assets/scene/${String(hour).padStart(2, "0")}.webp`,
    }),
  ),
);

/**
 * Ambience buckets. These are wider than a frame: they describe the mood of the
 * scene (haze, star density, UI warmth) and only change four times a day.
 */
export const SCENE_BUCKETS = Object.freeze(["dawn", "day", "dusk", "night"]);

/** Manual overrides offered in Settings, each pinned to a representative hour. */
export const SCENE_MODES = Object.freeze([
  Object.freeze({ id: "auto", label: "Auto" }),
  Object.freeze({ id: "dawn", label: "Dawn", hour: 6 }),
  Object.freeze({ id: "day", label: "Day", hour: 13 }),
  Object.freeze({ id: "dusk", label: "Dusk", hour: 19 }),
  Object.freeze({ id: "night", label: "Night", hour: 23 }),
]);

const MODE_IDS = new Set(SCENE_MODES.map((mode) => mode.id));

// Minutes since midnight. The night bucket wraps, so it is checked first.
const NIGHT_FROM = 20 * 60 + 30;
const DAWN_FROM = 5 * 60;
const DAY_FROM = 7 * 60 + 30;
const DUSK_FROM = 17 * 60;

/** Local minutes since midnight, tolerant of a clock that cannot be read. */
export function minutesOfDay(date = new Date()) {
  if (!date || typeof date.getHours !== "function") return 0;
  const hours = date.getHours();
  const minutes = date.getMinutes();
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0;
  return hours * 60 + minutes;
}

/** Wrap any number of minutes into 0..1439. */
function wrapMinutes(minutes) {
  const value = Number(minutes);
  if (!Number.isFinite(value)) return 0;
  return ((value % 1440) + 1440) % 1440;
}

/** Fall back to `auto` for anything that is not a known mode. */
export function sceneModeOf(value) {
  return MODE_IDS.has(value) ? value : "auto";
}

/** Which mood the sky is in. */
export function bucketAt(minutes) {
  const m = wrapMinutes(minutes);
  if (m >= NIGHT_FROM || m < DAWN_FROM) return "night";
  if (m < DAY_FROM) return "dawn";
  if (m < DUSK_FROM) return "day";
  return "dusk";
}

/** Frame index nearest to `minutes`, wrapping past midnight. */
export function frameAt(minutes) {
  return Math.round(wrapMinutes(minutes) / 60) % HOURS_PER_DAY;
}

/** Wrapped distance from one frame to another, in hours. */
export function frameDistance(from, to) {
  return ((to - from) % HOURS_PER_DAY + HOURS_PER_DAY) % HOURS_PER_DAY;
}

/** `"19"` -> `"19:00"` */
export function frameLabel(index) {
  return `${String(index).padStart(2, "0")}:00`;
}

/**
 * Resolve the scene for a moment in time.
 *
 * `mode` is `auto` or one of the manual buckets. Returns the frame to show, the
 * frame to warm up next, and the ambience bucket.
 */
export function phaseAt(date = new Date(), mode = "auto") {
  const safeMode = sceneModeOf(mode);
  const preset = SCENE_MODES.find((entry) => entry.id === safeMode && Number.isInteger(entry.hour));

  if (preset) {
    return {
      mode: preset.id,
      auto: false,
      index: preset.hour,
      next: (preset.hour + 1) % HOURS_PER_DAY,
      bucket: preset.id,
      minutes: preset.hour * 60,
      label: frameLabel(preset.hour),
    };
  }

  const minutes = minutesOfDay(date);
  const index = frameAt(minutes);

  return {
    mode: "auto",
    auto: true,
    index,
    next: (index + 1) % HOURS_PER_DAY,
    bucket: bucketAt(minutes),
    minutes,
    label: frameLabel(index),
  };
}

/** Source path for a frame index. */
export function frameSrc(index) {
  const hour = ((Math.trunc(Number(index)) || 0) % HOURS_PER_DAY + HOURS_PER_DAY) % HOURS_PER_DAY;
  return SCENE_FRAMES[hour].src;
}
