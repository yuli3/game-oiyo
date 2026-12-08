import { beforeEach, describe, expect, it } from "vitest";
import { SPIRITS } from "./spirit-vale";
import { addXp, clearSave, completion, dailyValleySeed, loadRun, loadSave, recordCatch, saveRun, valleyDayKey, xpOf } from "./spirit-vale-save";

const KEY = "oiyo:spirit-vale:v1";

/** Minimal localStorage stand-in — the module only needs get/set. */
function installStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  return store;
}

beforeEach(() => installStorage());

describe("saving caught spirits", () => {
  it("starts empty", () => {
    expect(loadSave().caught).toEqual([]);
  });

  it("records a catch and reads it back", () => {
    recordCatch(SPIRITS[0].id);
    expect(loadSave().caught).toEqual([SPIRITS[0].id]);
  });

  it("treats a repeat catch as a no-op", () => {
    recordCatch(SPIRITS[0].id);
    recordCatch(SPIRITS[0].id);
    expect(loadSave().caught).toEqual([SPIRITS[0].id]);
  });

  it("keeps catches in the order they happened", () => {
    recordCatch(SPIRITS[2].id);
    recordCatch(SPIRITS[0].id);
    expect(loadSave().caught).toEqual([SPIRITS[2].id, SPIRITS[0].id]);
  });

  it("refuses ids that are not in the roster", () => {
    recordCatch("pikachu");
    expect(loadSave().caught).toEqual([]);
  });

  it("clears back to empty", () => {
    recordCatch(SPIRITS[1].id);
    clearSave();
    expect(loadSave().caught).toEqual([]);
  });
});

describe("surviving a corrupt or hand-edited store", () => {
  it("ignores malformed JSON", () => {
    installStorage({ [KEY]: "{not json" });
    expect(loadSave().caught).toEqual([]);
  });

  it("ignores a non-object payload", () => {
    installStorage({ [KEY]: '"a string"' });
    expect(loadSave().caught).toEqual([]);
  });

  it("ignores a caught field that is not an array", () => {
    installStorage({ [KEY]: JSON.stringify({ caught: "dewvin" }) });
    expect(loadSave().caught).toEqual([]);
  });

  it("drops unknown ids but keeps the real ones", () => {
    installStorage({ [KEY]: JSON.stringify({ caught: [SPIRITS[0].id, "charizard", 42, null] }) });
    expect(loadSave().caught).toEqual([SPIRITS[0].id]);
  });

  it("de-duplicates so the counter cannot exceed the roster", () => {
    const id = SPIRITS[0].id;
    installStorage({ [KEY]: JSON.stringify({ caught: [id, id, id] }) });
    const save = loadSave();
    expect(save.caught).toEqual([id]);
    expect(completion(save).caught).toBeLessThanOrEqual(completion(save).total);
  });
});

describe("experience", () => {
  it("starts every spirit at zero", () => {
    expect(xpOf(loadSave(), SPIRITS[0].id)).toBe(0);
  });

  it("accumulates across wins", () => {
    addXp(SPIRITS[0].id, 30);
    addXp(SPIRITS[0].id, 45);
    expect(xpOf(loadSave(), SPIRITS[0].id)).toBe(75);
  });

  it("keeps spirits' experience separate", () => {
    addXp(SPIRITS[0].id, 30);
    addXp(SPIRITS[1].id, 10);
    const save = loadSave();
    expect(xpOf(save, SPIRITS[0].id)).toBe(30);
    expect(xpOf(save, SPIRITS[1].id)).toBe(10);
  });

  it("refuses unknown ids and non-positive amounts", () => {
    addXp("charizard", 100);
    addXp(SPIRITS[0].id, 0);
    addXp(SPIRITS[0].id, -50);
    addXp(SPIRITS[0].id, Number.NaN);
    const save = loadSave();
    expect(save.xp).toEqual({});
  });

  it("does not disturb the caught list", () => {
    recordCatch(SPIRITS[0].id);
    addXp(SPIRITS[0].id, 20);
    expect(loadSave().caught).toEqual([SPIRITS[0].id]);
  });

  it("survives a save written before experience existed", () => {
    // The field was added after release; older saves simply lack it.
    installStorage({ [KEY]: JSON.stringify({ caught: [SPIRITS[0].id] }) });
    const save = loadSave();
    expect(save.caught).toEqual([SPIRITS[0].id]);
    expect(save.xp).toEqual({});
  });

  it("drops corrupt experience entries but keeps sound ones", () => {
    installStorage({
      [KEY]: JSON.stringify({
        caught: [],
        xp: { [SPIRITS[0].id]: 40, [SPIRITS[1].id]: -5, charizard: 900, [SPIRITS[2].id]: "lots" },
      }),
    });
    expect(loadSave().xp).toEqual({ [SPIRITS[0].id]: 40 });
  });
});

describe("completion", () => {
  it("counts against the full roster", () => {
    recordCatch(SPIRITS[0].id);
    expect(completion(loadSave())).toEqual({ caught: 1, total: SPIRITS.length });
  });

  it("reaches the total when everything is caught", () => {
    for (const s of SPIRITS) recordCatch(s.id);
    const done = completion(loadSave());
    expect(done.caught).toBe(done.total);
  });
});

describe("the walk in progress", () => {
  const RUN_KEY = "oiyo:spirit-vale:run:v1";
  const today = "2026-12-07";

  it("has no run until one is saved", () => {
    expect(loadRun(today)).toBeNull();
  });

  it("restores a free valley with its position", () => {
    saveRun({ mode: "free", seed: 4242, day: "", x: 12.5, z: -30, facing: 1.2, wins: 3, catches: 1 });
    expect(loadRun(today)).toEqual({ mode: "free", seed: 4242, day: "", x: 12.5, z: -30, facing: 1.2, wins: 3, catches: 1 });
  });

  it("restores today's daily valley but not yesterday's", () => {
    saveRun({ mode: "daily", seed: dailyValleySeed(today), day: today, x: 1, z: 2, facing: 0, wins: 0, catches: 0 });
    expect(loadRun(today)?.mode).toBe("daily");
    expect(loadRun("2026-12-08")).toBeNull();
  });

  it("rejects a daily run whose seed was edited", () => {
    saveRun({ mode: "daily", seed: 1, day: today, x: 1, z: 2, facing: 0, wins: 0, catches: 0 });
    expect(loadRun(today)).toBeNull();
  });

  it("rejects positions outside the valley and damaged fields", () => {
    installStorage({ [RUN_KEY]: JSON.stringify({ mode: "free", seed: 3, x: 9999, z: 0 }) });
    expect(loadRun(today)).toBeNull();
    installStorage({ [RUN_KEY]: JSON.stringify({ mode: "walk", seed: 3, x: 0, z: 0 }) });
    expect(loadRun(today)).toBeNull();
    installStorage({ [RUN_KEY]: "{not json" });
    expect(loadRun(today)).toBeNull();
  });

  it("fills counters an older or edited run lacks", () => {
    installStorage({ [RUN_KEY]: JSON.stringify({ mode: "free", seed: 3, x: 0, z: 0, wins: -2 }) });
    expect(loadRun(today)).toEqual({ mode: "free", seed: 3, day: "", x: 0, z: 0, facing: 0, wins: 0, catches: 0 });
  });

  it("leaves the collection key untouched", () => {
    recordCatch(SPIRITS[0].id);
    saveRun({ mode: "free", seed: 5, day: "", x: 0, z: 0, facing: 0, wins: 0, catches: 0 });
    expect(loadSave().caught).toEqual([SPIRITS[0].id]);
  });
});

describe("the daily valley", () => {
  it("is the same all day and changes the next day", () => {
    expect(dailyValleySeed("2026-12-07")).toBe(dailyValleySeed("2026-12-07"));
    expect(dailyValleySeed("2026-12-07")).not.toBe(dailyValleySeed("2026-12-08"));
  });

  it("uses the local calendar date", () => {
    expect(valleyDayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("dated valley links", () => {
  it("reads only a real calendar date from ?valley=", async () => {
    const { parseSharedValleyDay } = await import("./spirit-vale-save");
    expect(parseSharedValleyDay("?valley=2026-12-07")).toBe("2026-12-07");
    expect(parseSharedValleyDay("?utm=x&valley=2027-01-31")).toBe("2027-01-31");
    expect(parseSharedValleyDay("?valley=2026-02-30")).toBeNull();
    expect(parseSharedValleyDay("?valley=12345")).toBeNull();
    expect(parseSharedValleyDay("?valley=1999-01-01")).toBeNull();
    expect(parseSharedValleyDay("")).toBeNull();
  });

  it("puts the date in the link a friend opens, and the friend gets the same seed", async () => {
    const { parseSharedValleyDay, valleyShareUrl, dailyValleySeed } = await import("./spirit-vale-save");
    const link = valleyShareUrl("https://game.oiyo.net/ko/spirit-vale/?ref=a#top", "2026-12-07");
    expect(link).toBe("https://game.oiyo.net/ko/spirit-vale/?ref=a&valley=2026-12-07");
    const day = parseSharedValleyDay(new URL(link).search)!;
    expect(dailyValleySeed(day)).toBe(dailyValleySeed("2026-12-07"));
    expect(valleyShareUrl(link, null)).toBe("https://game.oiyo.net/ko/spirit-vale/?ref=a");
  });
});
