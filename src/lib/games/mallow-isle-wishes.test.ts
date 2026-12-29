import { describe, expect, it } from "vitest";
import { applyIsleTool, createDefaultMallowSave, explainPlaceDecoration, type MallowIsleSave } from "./mallow-isle";
import { isleWishGranted, isleWishText, makeIsleWish } from "./mallow-isle-wishes";

describe("Mallow Isle neighbour wishes", () => {
  it("opens with flowers for the fox, close to the path", () => {
    const wish = makeIsleWish(createDefaultMallowSave().decorations, 0);
    expect(wish).toMatchObject({ who: "fox", want: "flowers" });
    expect(Math.hypot(wish!.x, wish!.z - 5.1)).toBeLessThan(5);
  });

  it("always marks a spot where the thing can really be placed, on every starting island", () => {
    for (let variant = 0; variant < 12; variant += 1) {
      let save: MallowIsleSave = createDefaultMallowSave(variant);
      for (let number = 0; number < 20; number += 1) {
        const wish = makeIsleWish(save.decorations, number);
        expect(wish, `island ${variant}, wish ${number}`).not.toBeNull();
        expect(explainPlaceDecoration(save.decorations, wish!.want, wish!.x, wish!.z)).toBeNull();
        const outcome = applyIsleTool(save, wish!.want, wish!.x, wish!.z, `w${number}`);
        expect(outcome.result).toBe("placed");
        expect(isleWishGranted(wish!, outcome.save)).toBe(true);
        save = outcome.save;
      }
    }
  });

  it("does not count the wrong thing or the wrong place", () => {
    const save = createDefaultMallowSave();
    const wish = makeIsleWish(save.decorations, 0)!;
    expect(isleWishGranted(wish, save)).toBe(false);
    expect(isleWishGranted(wish, applyIsleTool(save, "tree", wish.x, wish.z, "t").save)).toBe(false);
    expect(isleWishGranted(wish, applyIsleTool(save, "flowers", 8, -5, "f").save)).toBe(false);
  });

  it("reaches the first island goal within the first two wishes", () => {
    let save = createDefaultMallowSave();
    for (const number of [0, 1]) {
      const wish = makeIsleWish(save.decorations, number)!;
      save = applyIsleTool(save, wish.want, wish.x, wish.z, `w${number}`).save;
    }
    expect(save.cozy).toBeGreaterThanOrEqual(75);
  });

  it("speaks all six languages", () => {
    const asks = ["ko", "en", "ja", "zh", "fr", "es"].map((locale) => isleWishText(locale).ask.flowers);
    expect(new Set(asks).size).toBe(6);
  });
});
