import { Coords } from "@/game/Coords";
import { pickPlace, type Place } from "../weather/places";
import type { SoundTools } from "./SoundTools";
import { isTree } from "./Surroundings";
const TILE = Coords.LEPTONS_PER_TILE;
/** Places that are looked at to find a tree. */
const ATTEMPTS = 8;
/** Height above the ground from which leaves and snow come. */
const CROWN = 90;
/** Snow cover from which on it lies on the branches as well. */
const SNOWY = 0.3;
/** What is heard of trees that are shaken, broken and felled. */
export class Trees {
    constructor(private tools: SoundTools) { }
    /** The wave of an explosion runs through the trees around it. @param power As in `Blast` */
    shake(x: number, z: number, power: number): void {
        const { ctx: { random } } = this.tools;
        const reach = Math.min(3.5, 1 + power) * TILE;
        const tree = this.find(() => ({ x: x + random.spread(reach), z: z + random.spread(reach) }));
        if (tree) {
            this.rustle(tree, Math.min(1.2, 0.5 + 0.3 * power), 0.15);
            if (random.chance(0.3 * power)) {
                this.tools.voices.play("branch", tree, Math.min(1, 0.4 + 0.3 * power), { delay: random.range(0.1, 0.3) });
            }
        }
    }
    /** A gust shakes a tree somewhere in the view. @param when Seconds until it gets there */
    blowAt(strength: number, when?: (tree: Place) => number): void {
        const { view, random } = this.tools.ctx;
        const tree = this.find(() => pickPlace(view, random, 1));
        if (tree) {
            this.rustle(tree, strength, 0.6, when ? Math.max(0, when(tree)) : 0);
        }
    }
    /** The trunk bursts and the tree comes down. */
    fell(x: number, y: number, z: number): void {
        const { voices } = this.tools;
        voices.play("treeCrack", { x, y, z });
        voices.play("treeFall", { x, y, z });
    }
    /** Snow slides off its branches, or leaves come down. */
    private rustle({ x, z }: Place, loudness: number, delay: number, wait = 0): void {
        const { voices, ctx: { ground, terrain, random } } = this.tools;
        const isSnowy = ground.isSnowy || terrain.snowAt(x, z) > SNOWY;
        voices.play(isSnowy ? "snowSlide" : "leaves", { x, y: ground.groundY(x, z) + CROWN, z }, loudness, { delay: wait + random.next() * delay });
    }
    private find(pick: () => Place): (Place & { y: number }) | undefined {
        const { ground, source: { map } } = this.tools.ctx;
        for (let i = 0; i < ATTEMPTS; i++) {
            const { x, z } = pick();
            const tile = map.tiles.getByMapCoords(Math.floor(x / TILE), Math.floor(z / TILE));
            if (tile && map.tileOccupation.getObjectsOnTile(tile).some(isTree)) {
                return { x, y: ground.groundY(x, z), z };
            }
        }
        return undefined;
    }
}
