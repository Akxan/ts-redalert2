import { describe, expect, spyOn, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import { CaptureBuildingTask } from "@/game/gameobject/task/CaptureBuildingTask";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { Prng } from "@/game/Prng";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";

const ROOT = join(import.meta.dir, "../../..");
const MATCH_TIMESTAMP = 1766480123457;
/** Every recording names them since they are part of every match. */
const LATER_RULES = "damagedPower,fallingBridges";

function createReplay(): Replay {
    const replay = new Replay();
    replay.gameId = "0";
    replay.gameTimestamp = MATCH_TIMESTAMP;
    replay.engineVersion = "0.85.0";
    replay.modHash = "0";
    replay.gameOpts = {
        gameMode: 1, gameSpeed: 6, credits: 10000, unitCount: 0, shortGame: true, superWeapons: true,
        buildOffAlly: false, mcvRepacks: true, cratesAppear: false, mapTitle: "Test map", maxSlots: 2,
        mapOfficial: true, mapSizeBytes: 1, mapName: "test.map", mapDigest: "digest", destroyableBridges: true,
        multiEngineer: false, noDogEngiKills: false,
        humanPlayers: [{ name: "Player", countryId: 0, colorId: 0, startPos: 0, teamId: 0 }],
        aiPlayers: [],
    };
    replay.finish(601);
    return replay;
}

function load(text: string): Replay {
    const loaded = new Replay();
    loaded.unserialize(text);
    return loaded;
}

function roundTrip(replay: Replay): Replay {
    return load(replay.serialize());
}

function play(replay: Replay, hashes: Record<number, number>, onDiverged?: (tick: number) => void): void {
    const game: any = {
        currentTick: 0,
        speed: { value: 1 },
        desiredSpeed: { value: 1, onChange: { subscribe() { }, unsubscribe() { } } },
        update() { this.currentTick++; },
        getHash() { return hashes[this.currentTick - 1]; },
    };
    const turnManager = new ReplayTurnManager(game, replay, {});
    onDiverged && turnManager.onDiverged.subscribe(onDiverged);
    turnManager.init();
    while (turnManager.doGameTurn(0)) { }
}

describe("replay seed", () => {
    test("a saved skirmish replays the live game's random sequence", () => {
        const live = Prng.factory("0", MATCH_TIMESTAMP);
        const loaded = roundTrip(createReplay());
        const playback = Prng.factory(loaded.gameId, loaded.gameTimestamp);
        const draw = (prng: Prng) => Array.from({ length: 20 }, () => prng.generateRandomInt(0, 9999));
        expect(draw(playback)).toEqual(draw(live));
    });

    test("GameScreen records the exact timestamp used to seed the game", () => {
        const src = readFileSync(join(ROOT, "src/gui/screen/game/GameScreen.ts"), "utf8");
        expect(src).toContain("replay.gameTimestamp = timestamp;");
    });
});

describe("replay game options", () => {
    const captureDelay = (gameOpts: any) => CaptureBuildingTask.getCaptureDelaySeconds(
        { gameOpts, rules: { general: { engineerCaptureDelay: 12 } } },
        { owner: { isNeutral: false }, rules: { needsEngineer: false } },
    );

    // The lobby never sets instantCapture, so the unset option must survive as "off".
    test.each([undefined, false, true])("engineers capture as fast as in the live game (instantCapture: %p)", (instantCapture) => {
        const replay = createReplay();
        replay.gameOpts.instantCapture = instantCapture;
        expect(captureDelay(roundTrip(replay).gameOpts)).toBe(captureDelay(replay.gameOpts));
    });

    test("custom AI slots keep the uploaded bot that played them", () => {
        const ai = { difficulty: AiDifficulty.Custom, countryId: 1, colorId: 1, startPos: 1, teamId: 0 };
        const replay = createReplay();
        replay.gameOpts.aiPlayers = [undefined, { ...ai, customBotId: "second: bot, 机器人" }, { ...ai, difficulty: AiDifficulty.Easy }];
        replay.hashCheckpoints = [{ tick: 300, hash: 7 }];
        const loaded = roundTrip(replay);
        expect(loaded.gameOpts.aiPlayers.map((player: any) => player?.customBotId)).toEqual([undefined, "second: bot, 机器人", undefined]);
        expect(loaded.hashCheckpoints).toEqual(replay.hashCheckpoints);
    });
});

describe("replay of a match with burning trees", () => {
    const save = (burningTrees?: boolean) => {
        const replay = createReplay();
        replay.gameOpts.burningTrees = burningTrees;
        return replay;
    };

    test("plays with them again", () => {
        expect(roundTrip(save(true)).gameOpts.burningTrees).toBe(true);
        expect(save(true).serialize().split("\n")).toContain(`RULES burningTrees,weatherFires,${LATER_RULES}`);
    });

    test("puts them out in the rain only in recordings from matches that did so", () => {
        const old = save(true).serialize().replace(",weatherFires", "");
        expect(roundTrip(save(true)).gameOpts.calmFires).toBe(false);
        expect(load(old).gameOpts.calmFires).toBe(true);
        // Saved once more, it stays what it is.
        expect(load(old).serialize()).toBe(old);
    });

    test("recordings without them, also all older ones, keep their format and play without them", () => {
        expect(save(false).serialize()).toBe(save().serialize());
        expect(save().serialize()).toEndWith(`END 601\n\nRULES ${LATER_RULES}\n`);
        expect(roundTrip(save()).gameOpts.burningTrees).toBe(false);
    });

    test("keeps the lines Chrono Divide reads", () => {
        const [withTrees, without] = [save(true), save()].map((replay) => replay.serialize().split("\n"));
        const end = without.indexOf("END 601");
        expect(withTrees.slice(0, end + 1)).toEqual(without.slice(0, end + 1));
        expect(withTrees[end + 1]).toBe("");
    });
});

describe("replay of a match from before a rule was part of every match", () => {
    test.each([["damagedPower", "steadyPower"], ["fallingBridges", "firmBridges"]])("plays without %s", (rule, oldWay) => {
        const now = createReplay().serialize();
        expect((load(now).gameOpts as any)[oldWay]).toBe(false);
        const old = now.replace(LATER_RULES, LATER_RULES.split(",").filter((name) => name !== rule).join());
        const { gameOpts } = load(old) as any;
        expect([gameOpts.steadyPower, gameOpts.firmBridges]).toEqual([rule === "damagedPower", rule === "fallingBridges"]);
        // Saved once more, it stays what it is.
        expect(load(old).serialize()).toBe(old);
    });

    test("plays without all of them when it has no such line at all", () => {
        const old = createReplay().serialize().replace(`\nRULES ${LATER_RULES}\n`, "");
        expect(load(old).gameOpts).toMatchObject({ steadyPower: true, firmBridges: true, burningTrees: false });
        expect(load(old).serialize()).toBe(old);
    });

    test("bridges fall in the recordings of the hours before they were named", () => {
        const record = (day: string, rules: string, scale = 1) => {
            const replay = createReplay();
            replay.gameTimestamp = Date.parse(day) / scale;
            const { gameOpts } = load(replay.serialize().replace(`RULES ${LATER_RULES}`, `RULES ${rules}`)) as any;
            return [gameOpts.firmBridges, gameOpts.steadyPower];
        };
        expect(record("2026-12-24T23:45:00Z", "burningTrees")).toEqual([true, true]);
        expect(record("2026-12-25T05:00:00Z", "burningTrees")).toEqual([false, true]);
        expect(record("2026-12-25T05:00:00Z", "burningTrees", 1000)).toEqual([false, true]);
        // The fires that rain puts out came after them, whatever the clock of that computer said.
        expect(record("2026-12-01T05:00:00Z", "burningTrees,weatherFires")).toEqual([false, true]);
        expect(record("2027-01-01T00:00:00Z", "burningTrees,weatherFires,damagedPower")).toEqual([true, false]);
    });

    test("the format before this one is older than all of them", () => {
        const bytes: number[] = [], number = (value: number, size: number) => { for (let i = 0; i < size; i++) bytes.push(value / 2 ** (8 * i) & 255); };
        const text = (value: string) => { number(value.length, 2); bytes.push(...Buffer.from(value)); };
        number(0x52324152, 4), number(1, 2), text("0.85.0"), text("0"), text("0"), number(1, 4), number(601, 4), number(0, 8);
        text(JSON.stringify(createReplay().gameOpts)), text("old"), number(0, 4), number(0, 4), number(0, 4);
        expect(load(btoa(String.fromCharCode(...bytes))).gameOpts).toMatchObject({ steadyPower: true, firmBridges: true });
    });
});

describe("replay hash checkpoints", () => {
    const hashCheckpoints = [{ tick: 300, hash: 4294967295 }, { tick: 600, hash: 0 }];

    test("survive saving and loading", () => {
        const replay = createReplay();
        replay.hashCheckpoints = hashCheckpoints;
        expect(roundTrip(replay).hashCheckpoints).toEqual(hashCheckpoints);
    });

    test("leave the line Chrono Divide reads as debug info empty", () => {
        const replay = createReplay();
        replay.hashCheckpoints = hashCheckpoints;
        const lines = replay.serialize().split("\n");
        const end = lines.indexOf("END 601");
        expect(lines.slice(end + 1)).toEqual(["", "HASHES 300:4294967295,600:0", `RULES ${LATER_RULES}`, ""]);
    });

    test("are optional, and Chrono Divide debug info is not mistaken for them", () => {
        const serialized = createReplay().serialize().replace(`\nRULES ${LATER_RULES}\n`, "");
        expect(serialized).toEndWith("END 601\n");
        const loaded = new Replay();
        loaded.unserialize(`${serialized}${btoa("\0e\0r\0r")}\n`);
        expect(loaded.hashCheckpoints).toEqual([]);
        expect(loaded.endTick).toBe(601);
    });

    test("playback of a saved replay warns only when the simulation diverges", () => {
        const replay = createReplay();
        replay.hashCheckpoints = hashCheckpoints;
        const loaded = roundTrip(replay);
        const warn = spyOn(console, "warn").mockImplementation(() => { });
        try {
            play(loaded, { 300: 4294967295, 600: 0 });
            expect(warn).not.toHaveBeenCalled();
            play(loaded, { 300: 4294967295, 600: 1 });
            expect(warn).toHaveBeenCalledTimes(1);
            expect(warn.mock.calls[0][0]).toContain("Desync detected at tick 600");
        }
        finally {
            warn.mockRestore();
        }
    });

    test("the first one that is missed is told once, a match that stays the same tells nothing", () => {
        const replay = createReplay();
        replay.hashCheckpoints = hashCheckpoints;
        const loaded = roundTrip(replay), told: number[] = [];
        const warn = spyOn(console, "warn").mockImplementation(() => { });
        try {
            play(loaded, { 300: 4294967295, 600: 0 }, (tick) => told.push(tick));
            expect(told).toEqual([]);
            play(loaded, { 300: 5, 600: 5 }, (tick) => told.push(tick));
            expect(told).toEqual([300]);
        }
        finally {
            warn.mockRestore();
        }
    });
});
