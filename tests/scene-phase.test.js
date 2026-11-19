import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";

import {
  HOURS_PER_DAY,
  MINUTES_PER_FRAME,
  FRAMES_PER_DAY,
  SCENE_FRAMES,
  SCENE_BUCKETS,
  SCENE_MODES,
  minutesOfDay,
  sceneModeOf,
  bucketAt,
  frameAt,
  frameDistance,
  frameLabel,
  phaseAt,
  frameSrc,
} from "../js/scene-phase.js";

const at = (hours, minutes = 0) => new Date(2026, 0, 15, hours, minutes, 0, 0);

// ------------------------------------------------------------------ frames

test("the cycle has one frame per quarter hour, in order and zero padded", () => {
  assert.equal(HOURS_PER_DAY, 24);
  assert.equal(MINUTES_PER_FRAME, 15);
  assert.equal(FRAMES_PER_DAY, 96);
  assert.equal(SCENE_FRAMES.length, 96);
  assert.deepEqual(
    SCENE_FRAMES.map((frame) => frame.minutes),
    Array.from({ length: 96 }, (_, i) => i * 15),
  );
  assert.equal(SCENE_FRAMES[0].src, "assets/scene/lake/0000.webp");
  assert.equal(SCENE_FRAMES[1].src, "assets/scene/lake/0015.webp");
  assert.equal(SCENE_FRAMES[4].src, "assets/scene/lake/0100.webp");
  assert.equal(SCENE_FRAMES[76].src, "assets/scene/lake/1900.webp");
  assert.equal(SCENE_FRAMES[95].src, "assets/scene/lake/2345.webp");
});

test("frame labels are readable clock times", () => {
  assert.equal(SCENE_FRAMES[0].label, "00:00");
  assert.equal(SCENE_FRAMES[5].label, "01:15");
  assert.equal(SCENE_FRAMES[76].label, "19:00");
  assert.equal(SCENE_FRAMES[95].label, "23:45");
});

test("every frame file ships with the page", () => {
  for (const frame of SCENE_FRAMES) {
    const url = new URL(`../${frame.src}`, import.meta.url);
    assert.ok(existsSync(url), `missing ${frame.src}`);
  }
});

test("frameAt picks the nearest quarter hour and wraps past midnight", () => {
  assert.equal(frameAt(0), 0);
  assert.equal(frameAt(7), 0);
  assert.equal(frameAt(8), 1);
  assert.equal(frameAt(19 * 60 + 10), 77);
  assert.equal(frameAt(19 * 60 + 37), 78);
  assert.equal(frameAt(19 * 60 + 38), 79);
  assert.equal(frameAt(19 * 60 + 30), 78);
  assert.equal(frameAt(23 * 60 + 45), 95);
  assert.equal(frameAt(23 * 60 + 53), 0);
  assert.equal(frameAt(1440), 0);
  assert.equal(frameAt(1440 * 2 + 60 * 5), 20);
});

test("frameAt tolerates nonsense input", () => {
  assert.equal(frameAt(Number.NaN), 0);
  assert.equal(frameAt(-60), 92);
});

test("frameDistance measures the short way round in quarter hours", () => {
  assert.equal(frameDistance(76, 77), 1);
  assert.equal(frameDistance(95, 0), 1);
  assert.equal(frameDistance(0, 95), 95);
  assert.equal(frameDistance(24, 24), 0);
});

test("frameSrc wraps any index", () => {
  assert.equal(frameSrc(0), "assets/scene/lake/0000.webp");
  assert.equal(frameSrc(96), "assets/scene/lake/0000.webp");
  assert.equal(frameSrc(-1), "assets/scene/lake/2345.webp");
});

test("frameLabel is a zero-padded clock time", () => {
  assert.equal(frameLabel(24), "06:00");
  assert.equal(frameLabel(76), "19:00");
  assert.equal(frameLabel(77), "19:15");
});

// ----------------------------------------------------------------- buckets

test("buckets change exactly on their half-hour boundaries", () => {
  assert.equal(bucketAt(0), "night");
  assert.equal(bucketAt(4 * 60 + 59), "night");
  assert.equal(bucketAt(5 * 60), "dawn");
  assert.equal(bucketAt(7 * 60 + 29), "dawn");
  assert.equal(bucketAt(7 * 60 + 30), "day");
  assert.equal(bucketAt(16 * 60 + 59), "day");
  assert.equal(bucketAt(17 * 60), "dusk");
  assert.equal(bucketAt(20 * 60 + 29), "dusk");
  assert.equal(bucketAt(20 * 60 + 30), "night");
  assert.equal(bucketAt(23 * 60 + 59), "night");
});

test("every bucket has a name the stylesheet can target", () => {
  for (const minutes of [0, 360, 720, 1200]) {
    assert.ok(SCENE_BUCKETS.includes(bucketAt(minutes)));
  }
});

// ------------------------------------------------------------------- modes

test("manual modes pin a representative frame", () => {
  const dawn = phaseAt(at(13), "dawn");
  assert.equal(dawn.mode, "dawn");
  assert.equal(dawn.auto, false);
  assert.equal(dawn.index, 24);
  assert.equal(dawn.bucket, "dawn");
  assert.equal(dawn.label, "06:00");

  assert.equal(phaseAt(at(13), "day").index, 52);
  assert.equal(phaseAt(at(13), "dusk").index, 76);
  assert.equal(phaseAt(at(13), "night").index, 92);
});

test("an unknown mode falls back to auto", () => {
  assert.equal(sceneModeOf("evening"), "auto");
  assert.equal(sceneModeOf(undefined), "auto");
  assert.equal(sceneModeOf("dusk"), "dusk");
  assert.equal(phaseAt(at(13), "nope").auto, true);
});

test("every mode is offered exactly once", () => {
  const ids = SCENE_MODES.map((mode) => mode.id);
  assert.deepEqual(ids, ["auto", "dawn", "day", "dusk", "night"]);
  assert.equal(new Set(ids).size, ids.length);
});

// -------------------------------------------------------------------- auto

test("auto follows the local clock", () => {
  const morning = phaseAt(at(6, 40));
  assert.equal(morning.auto, true);
  assert.equal(morning.index, 27);
  assert.equal(morning.bucket, "dawn");
  assert.equal(morning.label, "06:45");
  assert.equal(morning.next, 28);

  const evening = phaseAt(at(19, 20));
  assert.equal(evening.index, 77);
  assert.equal(evening.bucket, "dusk");

  const late = phaseAt(at(23, 40));
  assert.equal(late.index, 95);
  assert.equal(late.next, 0);
  assert.equal(late.bucket, "night");
});

test("minutesOfDay reads the clock and survives a broken one", () => {
  assert.equal(minutesOfDay(at(19, 42)), 19 * 60 + 42);
  assert.equal(minutesOfDay(null), 0);
  assert.equal(minutesOfDay("19:42"), 0);
  assert.equal(minutesOfDay(undefined), minutesOfDay(new Date()));
});

test("the scene never advances by more than one frame per repaint", () => {
  // Guards the crossfade rule: a tab that slept through the night should snap
  // instead of animating a stale frame for ten seconds. Seven minutes past a
  // frame still resolves to that frame; one frame later is exactly one step.
  for (let index = 0; index < FRAMES_PER_DAY; index += 1) {
    assert.equal(frameAt(index * MINUTES_PER_FRAME + 7), index);
    assert.equal(frameDistance(
      frameAt(index * MINUTES_PER_FRAME + 7),
      frameAt((index + 1) * MINUTES_PER_FRAME + 7),
    ), 1);
  }
});
