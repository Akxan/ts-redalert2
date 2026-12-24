import type { OriginalSounds } from "@/engine/sound/OriginalSounds";
import type { Take } from "@/engine/vfx/sound/recordings";
import { SCENE_BOOK, type SceneBook, type SceneLoop, type SceneSingle } from "./levels";
import { LOUDNESS, toWave } from "./originalWave";
/**
 * Sounds of the game for what happens in the scene. Missing here is what the game has no recording of: guns and hits far
 * away, shells that fly over, long bursts of flak, salvos, jets, tracks and falling pieces.
 */
const SINGLES: Partial<Record<SceneSingle, readonly string[]>> = {
    howitzerNear: ["GrandCannonAttack"],
    tankGunNear: ["GrizzlyTankAttack", "RhinoTankAttack"],
    tankGunMid: ["GrizzlyTankAttack", "RhinoTankAttack"],
    machineGun: ["SentryGunAttack"],
    rifle: ["GIAttack", "ConscriptAttack"],
    rifleFar: ["GIAttack", "ConscriptAttack"],
    rocket: ["IFVAttackAir"],
    blastNear: ["Explosion11", "Explosion12", "Explosion15"],
    blastMid: ["Explosion11", "Explosion12", "Explosion15"],
    burstNear: ["Explosion10", "Explosion13"],
    burstMid: ["Explosion10", "Explosion13"],
    wreckNear: ["GenVehicleDie"],
    rubble: ["BuildingDamaged"],
    coilCharge: ["TeslaCoilPowerUp"],
    coilStrike: ["TeslaCoilAttack"],
    beamCharge: ["PrismTowerPowerUp"],
    beamStrike: ["PrismTowerAttack"],
    gunshipFalls: ["GenAircraftCrash"],
};
const LOOPS: Partial<Record<SceneLoop, string>> = {
    gunship: "BlackOpsMoveLoop",
    propellers: "PDPlaneMoveLoop",
    airship: "KirovMoveLoop",
    fireSmall: "BuildingFireMed",
    fireBig: "BuildingFireBig",
    river: "_Amb_River",
    crickets: "_Amb_CricketBed",
};
const FOLDER = "original/";
interface Source {
    pieces: readonly string[];
    isLoop: boolean;
}
/** The recordings of the scene with those of the player in the place of ours wherever he has some that fit. */
export class Originals {
    readonly book: SceneBook;
    private sources = new Map<string, Source>();
    constructor(private sounds: OriginalSounds) {
        const singles: Record<SceneSingle, readonly Take[]> = { ...SCENE_BOOK.singles };
        const loops: Record<SceneLoop, Take> = { ...SCENE_BOOK.loops };
        for (const [name, keys] of Object.entries(SINGLES)) {
            const takes = keys.flatMap((key) => sounds.find(key)).map((piece) => this.add(piece, [piece], false));
            if (takes.length) {
                singles[name as SceneSingle] = takes;
            }
        }
        for (const [name, key] of Object.entries(LOOPS)) {
            const pieces = sounds.find(key);
            if (pieces.length) {
                loops[name as SceneLoop] = this.add(key, pieces, true);
            }
        }
        this.book = { ...SCENE_BOOK, singles, loops };
    }
    has(file: string): boolean {
        return this.sources.has(file);
    }
    async read(file: string): Promise<ArrayBuffer> {
        // Unpacking takes some milliseconds: never two of them in one frame.
        await new Promise((resolve) => setTimeout(resolve));
        const { pieces, isLoop } = this.sources.get(file)!;
        return toWave(pieces.map((piece) => this.sounds.read(piece).getData()), isLoop);
    }
    private add(name: string, pieces: readonly string[], isLoop: boolean): Take {
        const file = FOLDER + name;
        this.sources.set(file, { pieces, isLoop });
        return [file, 0, Infinity, LOUDNESS];
    }
}
