import { describe, expect, test } from "bun:test";
import { PreferredHostOpts } from "@/gui/screen/mainMenu/lobby/PreferredHostOpts";

describe("the option for burning trees", () => {
    test("is on for new players and for those who chose their options before it existed", () => {
        const chosenBefore = "6;10000;10;1;1;1;1;0;;0;1;0;0";
        expect(new PreferredHostOpts().burningTrees).toBe(true);
        expect(new PreferredHostOpts().unserialize(chosenBefore).burningTrees).toBe(true);
    });

    test("stays off for whoever switched it off", () => {
        const options = new PreferredHostOpts();
        options.burningTrees = false;
        expect(new PreferredHostOpts().unserialize(options.serialize()).burningTrees).toBe(false);
    });
});
