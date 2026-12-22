import { sampleAgentRun } from "@tesseract/protocol/fixtures";

import { SHAKE, WINDOW_SIZE } from "@/features/floating-chat/utils/constants";
import { defaultFrame, fitFrame, isFrame, liftFrame, resizeFrame } from "@/features/floating-chat/utils/frame";
import { commandLink } from "@/features/floating-chat/utils/links";
import { addQuickRun, quickRuns } from "@/features/floating-chat/utils/quick-runs";
import { detectShake, RESTING } from "@/features/floating-chat/utils/shake";

const BOUNDS = { left: 8, top: 60, right: 385, bottom: 800 };

describe("window frame", () => {
  it("starts in the bottom right corner", () => {
    expect(defaultFrame(BOUNDS)).toEqual({ x: 385 - WINDOW_SIZE.width, y: 800 - WINDOW_SIZE.height, width: WINDOW_SIZE.width, height: WINDOW_SIZE.height });
  });

  it("stays inside the screen and never gets too small", () => {
    expect(fitFrame({ x: -50, y: 2000, width: 10, height: 9000 }, BOUNDS)).toEqual({ x: 8, y: 60, width: WINDOW_SIZE.minWidth, height: 740 });
  });

  it("resizes from its corner without moving", () => {
    const frame = { x: 20, y: 100, width: 300, height: 400 };
    expect(resizeFrame(frame, 30, 40, BOUNDS)).toEqual({ x: 20, y: 100, width: 330, height: 440 });
    expect(resizeFrame(frame, 500, 5000, BOUNDS)).toEqual({ x: 20, y: 100, width: 365, height: 700 });
  });

  it("moves above the keyboard and shrinks once it reaches the top", () => {
    const frame = { x: 20, y: 300, width: 300, height: 400 };
    expect(liftFrame(frame, BOUNDS, 852)).toEqual(frame);
    expect(liftFrame(frame, BOUNDS, 500)).toEqual({ ...frame, y: 100 });
    expect(liftFrame(frame, BOUNDS, 360)).toEqual({ ...frame, y: 60, height: 300 });
  });

  it("recognizes saved frames", () => {
    expect(isFrame({ x: 1, y: 2, width: 3, height: 4 })).toBe(true);
    expect(isFrame({ x: 1, y: 2, width: "3", height: 4 })).toBe(false);
    expect(isFrame(null)).toBe(false);
  });
});

describe("detectShake", () => {
  const swing = { x: SHAKE.threshold + 1.2, y: 0, z: 0 };
  const run = (samples: [number, typeof swing][]) => {
    let state = RESTING;
    return samples.map(([at, sample]) => {
      const next = detectShake(state, sample, at);
      state = next.state;
      return next.shaken;
    });
  };

  it("fires on repeated hard swings, once per shake", () => {
    expect(run([[0, swing], [200, swing], [400, swing], [600, swing], [800, swing], [1000, swing]])).toEqual([false, false, true, false, false, false]);
  });

  it("fires again after the cooldown", () => {
    const later = 400 + SHAKE.cooldownMs;
    expect(run([[0, swing], [200, swing], [400, swing], [later, swing], [later + 200, swing], [later + 400, swing]]).filter(Boolean)).toHaveLength(2);
  });

  it("ignores rest, walking, one bump and slow swings", () => {
    expect(run([[0, { x: 0, y: 0, z: 1 }], [200, { x: 0.6, y: 0.4, z: 1.3 }], [400, { x: 0, y: 0, z: 1.8 }]])).toEqual([false, false, false]);
    expect(run([[0, swing], [30, swing], [60, swing], [90, swing]]).some(Boolean)).toBe(false);
    expect(run([[0, swing], [800, swing], [1600, swing], [2400, swing]]).some(Boolean)).toBe(false);
  });
});

describe("quick runs", () => {
  it("keeps the newest first, without repeats, up to the limit", () => {
    expect(addQuickRun(["b", "a"], "a", 5)).toEqual(["a", "b"]);
    expect(addQuickRun(["b", "a"], "c", 2)).toEqual(["c", "b"]);
  });

  it("follows a chat to its newest turn and drops deleted runs", () => {
    const sent = { ...sampleAgentRun, id: "run_sent", sessionId: "ses", startedAt: "2026-01-01T00:00:00.000Z" };
    const reply = { ...sent, id: "run_reply", startedAt: "2026-01-02T00:00:00.000Z" };
    expect(quickRuns(["run_gone", "run_sent"], [sent, reply])).toEqual([{ id: "run_sent", latest: reply }]);
  });
});

it("links a command to its output", () => {
  expect(commandLink({ kind: "build", id: "b1" })).toBe("tesseract://sandbox/builds/b1");
  expect(commandLink({ kind: "process", id: "p1", projectId: "app" })).toBe("tesseract://sandbox/projects/app?process=p1");
});
