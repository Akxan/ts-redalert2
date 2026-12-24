import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import { IniFile } from "@/data/IniFile";
import { EvaSpecs } from "@/engine/sound/EvaSpecs";
import { SideType } from "@/game/SideType";

const ROOT = join(import.meta.dir, "../../..");
const EVA_INI = "[DialogList]\n0=EVA_Ready\n[EVA_Ready]\nText=Ready\nAllied=ceva001\nRussian=csof001\nType=QUEUE\nPriority=NORMAL\n";

describe("EVA voice side", () => {
    test("each side gets its own voice", () => {
        const getSound = (side: SideType) => new EvaSpecs(side).readIni(new IniFile(EVA_INI)).getSpec("EVA_Ready")?.sound;
        expect(getSound(SideType.GDI)).toBe("ceva001");
        expect(getSound(SideType.Nod)).toBe("csof001");
    });

    test("GameScreen uses the local player's side, not a fixed one", () => {
        const src = readFileSync(join(ROOT, "src/gui/screen/game/GameScreen.ts"), "utf8");
        expect(src).toContain("new EvaSpecs(hudSide)");
        expect(src).not.toContain("new EvaSpecs(SideType.");
    });
});
