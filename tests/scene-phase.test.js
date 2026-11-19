import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";

import {
  HOURS_PER_DAY,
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

test("the cycle has one frame per hour, in order and zero padded", () => {
  assert.equal(HOURS_PER_DAY, 24);
  assert.equal(SCENE_FRAMES.length, 24);
  assert.deepEqual(
    SCENE_FRAMES.map((frame) => frame.hour),
    Array.from({ length: 24 }, (_, i) => i),
  );
  assert.equal(SCENE_FRAMES[0].src, "assets/scene/00.webp");
  assert.equal(SCENE_FRAMES[7].src, "assets/scene/07.webp");
  assert.equal(SCENE_FRAMES[23].src, "assets/scene/23.webp");
});

test("every frame file ships with the page", () => {
  for (const frame of SCENE_FRAMES) {
    const url = new URL(`../${frame.src}`, import.meta.url);
    assert.ok(existsSync(url), `missing ${frame.src}`);
  }
});

test("frameAt picks the nearest hour and wraps past midnight", () => {
  assert.equal(frameAt(0), 0);
  assert.equal(frameAt(19 * 60 + 10), 19);
  assert.equal(frameAt(19 * 60 + 29), 19);
  assert.equal(frameAt(19 * 60 + 30), 20);
  assert.equal(frameAt(23 * 60 + 45), 0);
  assert.equal(frameAt(1440), 0);
  assert.equal(frameAt(1440 * 2 + 60 * 5), 5);
});

test("frameAt tolerates nonsense input", () => {
  assert.equal(frameAt(Number.NaN), 0);
  assert.equal(frameAt(-60), 23);
});

test("frameDistance measures the short way round", () => {
  assert.equal(frameDistance(19, 20), 1);
  assert.equal(frameDistance(23, 0), 1);
  assert.equal(frameDistance(0, 23), 23);
  assert.equal(frameDistance(6, 6), 0);
});

test("frameSrc wraps any index", () => {
  assert.equal(frameSrc(0), "assets/scene/00.webp");
  assert.equal(frameSrc(24), "assets/scene/00.webp");
  assert.equal(frameSrc(-1), "assets/scene/23.webp");
});

test("frameLabel is a zero-padded hour", () => {
  assert.equal(frameLabel(6), "06:00");
  assert.equal(frameLabel(19), "19:00");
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
  assert.equal(dawn.index, 6);
  assert.equal(dawn.bucket, "dawn");
  assert.equal(dawn.label, "06:00");

  assert.equal(phaseAt(at(13), "day").index, 13);
  assert.equal(phaseAt(at(13), "dusk").index, 19);
  assert.equal(phaseAt(at(13), "night").index, 23);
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
  assert.equal(morning.index, 7);
  assert.equal(morning.bucket, "dawn");
  assert.equal(morning.label, "07:00");
  assert.equal(morning.next, 8);

  const evening = phaseAt(at(19, 20));
  assert.equal(evening.index, 19);
  assert.equal(evening.bucket, "dusk");

  const late = phaseAt(at(23, 40));
  assert.equal(late.index, 0);
  assert.equal(late.next, 1);
  assert.equal(late.bucket, "night");
});

test("minutesOfDay reads the clock and survives a broken one", () => {
  assert.equal(minutesOfDay(at(19, 42)), 19 * 60 + 42);
  assert.equal(minutesOfDay(null), 0);
  assert.equal(minutesOfDay("19:42"), 0);
  assert.equal(minutesOfDay(undefined), minutesOfDay(new Date()));
});

test("the scene never advances by more than a few frames per repaint", () => {
  // Guards the crossfade rule: a tab that slept through the night should snap
  // instead of animating a stale frame for ten seconds.
  for (let hours = 0; hours < 24; hours += 1) {
    const before = phaseAt(at(hours, 31)).index;
    const after = phaseAt(at((hours + 1) % 24, 31)).index;
    assert.equal(frameDistance(before, after), 1);
  }
});
