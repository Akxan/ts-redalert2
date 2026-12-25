import { EventType } from "@/game/event/EventType";
import { InfDeathType } from "@/game/gameobject/infantry/InfDeathType";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { classifyDeath, DeathKind } from "../../wreck/match/deathKind";
import { describeFootprint } from "../../wreck/match/describe";
import type { MatchObject } from "../../wreck/match/matchTypes";
import type { Push } from "../Fragments";
import type { Attacker } from "../readCasualty";
import type { CrewPieces, CrewTools } from "./CrewPieces";
import { Suit } from "./occupants";
/** A building as the rules describe it, as far as the people in it matter. */
export interface StaffedBuilding extends Omit<MatchObject, "rules" | "owner"> {
    rules?: MatchObject["rules"] & { isBaseDefense?: boolean; gate?: boolean; techLevel?: number; canBeOccupied?: boolean; capturable?: boolean };
    owner?: { color?: { asHex(): number }; country?: { side?: number } };
    garrisonTrait?: { units: readonly unknown[] };
}
/** Somebody who has not been thrown out yet. */
interface Person extends Push {
    suit: Suit;
    owner: number;
    height: number;
    force: number;
    isBurnt: boolean;
    detail: number;
    wait: number;
}
/** Defences that somebody sits in. All others fire on their own. */
const MANNED = /^(GAPILL|NABNKR|GTGCAN|NAFLAK)$/;
/** Houses of a town that people live or work in, although no soldier gets into them. What else is like that is a monument, a silo or a crate. */
const INHABITED = /^(CITY0\d|CAARMR|CAWASH01|CAWASH16|CACOLO01|CAMSC01)$/;
/** People in a building of one cell, and how many more there are for each further cell. */
const FIRST = 1;
const PER_CELL = 0.32;
const MOST = 6;
const MAX_PEOPLE = 40;
const MAX_PER_FRAME = 2;
const DEFAULT_OWNER = 0xd8432f;
const LEVEL = 104.5;
/** Pixels around the screen in which it is worth the effort. */
const VIEW_MARGIN = 160;
/** From the wall to where somebody gets out of the dust. */
const OUTSIDE = 34;
/** Seconds from the end of a building until the first and the last of its people are thrown out. */
const [EARLY, LATE] = [0.05, 1.3];
/** Share of the whole bodies, all others are torn apart. */
const WHOLE = 0.45;
/** Ways to die that leave everybody black. */
const HOT: ReadonlySet<InfDeathType | undefined> = new Set([InfDeathType.Fire, InfDeathType.Electro, InfDeathType.Nuke]);
/** Nobody works in walls, gates, lamps, monuments and defences that fire on their own. */
export function countStaff({ name = "", rules = {}, art, garrisonTrait }: StaffedBuilding): number {
    const id = name.toUpperCase(), { canBeOccupied, capturable, constructionYard, gate, isBaseDefense, techLevel = -1 } = rules;
    const isEntered = canBeOccupied || capturable || constructionYard || techLevel >= 0 || INHABITED.test(id);
    // Soldiers in a house die as what they are.
    if (gate || !isEntered || garrisonTrait?.units.length || (isBaseDefense && !MANNED.test(id))) {
        return 0;
    }
    const { width = 1, height = 1 } = art?.foundation ?? {};
    return Math.min(MOST, Math.round(FIRST + (width * height - 1) * PER_CELL));
}
/** The people in the buildings of a base and in the houses of a town: they are thrown out of the walls while these come down. */
export class HouseCrews {
    private people: Person[] = [];
    constructor(private ctx: VfxContext, private tools: CrewTools, private pieces: CrewPieces) { }
    get count(): number {
        return this.people.length;
    }
    connect(world: VfxWorld): void {
        world.on(EventType.ObjectDestroy, ({ target, attackerInfo }: { target: StaffedBuilding & MatchObject; attackerInfo?: Attacker }) => {
            if (this.ctx.source.settings.gore.value && target.isBuilding?.() && classifyDeath(target) === DeathKind.Building) {
                this.enter(world, target, attackerInfo);
            }
        });
    }
    update(dt: number): void {
        let started = 0, kept = 0;
        for (const person of this.people) {
            person.wait -= dt;
            if (person.wait > 0 || started >= MAX_PER_FRAME) {
                this.people[kept++] = person;
            }
            else {
                started++;
                this.throwOut(person);
            }
        }
        this.people.length = kept;
    }
    clear(): void {
        this.people.length = 0;
    }
    private enter(world: VfxWorld, building: StaffedBuilding & MatchObject, attacker: Attacker | undefined): void {
        const { random, view, zeros } = this.ctx, { x, y, z, width, depth, levels } = describeFootprint(building);
        const centerX = x + width / 2, centerZ = z + depth / 2;
        // One of the strongest explosions leaves nobody.
        if (!world.isRevealed(centerX, centerZ) || zeros.findFresh(centerX, centerZ) || !view.contains(centerX, y, centerZ, VIEW_MARGIN)) {
            return;
        }
        const people = countStaff(building), { rules = {}, owner } = building, side = owner?.country?.side;
        const isCivil = side === undefined || side > 2 || (rules.techLevel ?? -1) < 0 && !rules.constructionYard;
        const suit = isCivil ? Suit.Civilian : side === 0 ? Suit.Allied : side === 1 ? Suit.Soviet : Suit.Third;
        const isHot = HOT.has(attacker?.weapon?.warhead?.rules?.infDeath as InfDeathType | undefined);
        const from = attacker?.obj?.position?.worldPosition, away = from ? Math.atan2(centerZ - from.z, centerX - from.x) : undefined;
        for (let i = 0; i < people && this.people.length < MAX_PEOPLE; i++) {
            // Most of them go the way of the blow, some through the other walls.
            const angle = away !== undefined && random.chance(0.6) ? away + random.spread(0.9) : random.next() * Math.PI * 2;
            const dirX = Math.cos(angle), dirZ = Math.sin(angle);
            const reach = Math.min(width / 2 / Math.max(0.001, Math.abs(dirX)), depth / 2 / Math.max(0.001, Math.abs(dirZ))) + OUTSIDE;
            this.people.push({
                x: centerX + dirX * reach, y, z: centerZ + dirZ * reach, dirX, dirZ, suit, owner: owner?.color?.asHex() ?? DEFAULT_OWNER,
                height: random.range(30, Math.max(60, Math.min(3, levels) * LEVEL * 0.7)), force: random.range(170, 380), isBurnt: random.chance(isHot ? 0.9 : 0.25),
                detail: this.people.length < 12 ? 1 : 0.5, wait: random.range(EARLY, LATE),
            });
        }
    }
    private throwOut({ suit, owner, height, force, isBurnt, detail, ...push }: Person): void {
        const { ctx: { amount, random, ground }, pieces, tools } = this, wet = (isBurnt ? 0.4 : 1) * detail;
        push.y = ground.floorY(push.x, push.z, push.y + 20);
        if (!random.chance(WHOLE) || !pieces.throwBody(pieces.getLook(suit, owner), push, height, force, 0.5, isBurnt)) {
            pieces.tearLimbs(suit, owner, push, height, amount(random.range(1.4, 3.2) * detail), force * 1.2, isBurnt ? 0.95 : 0.15);
            tools.fragments.scatter(push, height, 2 * wet, force * 0.6);
        }
        pieces.dropClothes(push, height, suit, owner, amount(0.4 * detail), amount(0.35 * detail), amount(0.8 * detail), force);
        pieces.puff(push, height, 2 * wet, 9 * wet, force);
        pieces.splash(push, amount(1.8 * wet), 150);
        pieces.splashWalls(push, height, random.round(0.6 * wet));
        tools.bleeding.open(push.x + push.dirX * 40, push.y, push.z + push.dirZ * 40, 0.3 * wet, 1.2, 0.5);
    }
}
