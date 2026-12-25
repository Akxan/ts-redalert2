import { describe, expect, spyOn, test } from "bun:test";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { startSmallMatch } from "./smallMatch";

const RECORDINGS = join(import.meta.dir, "recordings");
/** What to do is told where the test fails, since the easy way, a new recording in place of the old one, would hide the fault. */
const ADVICE = "The match is not the recorded one any more. If the rule was changed on purpose, give it an option and let old recordings keep the old way (Replay.ts), "
    + "then add a recording with scripts/recordings/record.ts. Otherwise it is an error in src/game. Never replace an old recording.";

/** A match of six minutes with rules and land of its own, so that no file of the original game is needed. */
describe("recordings of earlier versions", () => {
    const files = readdirSync(RECORDINGS).filter((file) => file.endsWith(".rpl"));

    test("there is at least one", () => expect(files).not.toBeEmpty());

    test.each(files)("%s still plays as it was played", (file) => {
        const mutes = (["log", "info", "debug", "warn"] as const).map((level) => spyOn(console, level).mockImplementation(() => { }));
        try {
            const replay = new Replay();
            replay.unserialize(readFileSync(join(RECORDINGS, file), "utf8"));
            const game = startSmallMatch(replay.gameId, replay.gameTimestamp, replay.gameOpts), actions = new ActionFactory(), missed: number[] = [];
            new ActionFactoryReg().register(actions, game, undefined);
            const turns = new ReplayTurnManager(game, replay, actions);
            turns.onDiverged.subscribe((tick) => missed.push(tick));
            turns.init();
            while (!missed.length && turns.doGameTurn(0));
            expect(missed, ADVICE).toEqual([]);
            // The last checkpoint is at the very end, so nothing was left out.
            expect(replay.hashCheckpoints[replay.hashCheckpoints.length - 1]?.tick).toBe(replay.endTick);
        }
        finally {
            mutes.forEach((mute) => mute.mockRestore());
        }
    }, 120_000);
});
