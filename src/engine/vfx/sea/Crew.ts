import { ObjectType } from "@/engine/type/ObjectType";
import { SideType } from "@/game/SideType";
import { BodyType } from "../core/BodyPool";
import type { GroundModel } from "../core/GroundModel";
import { Film } from "../core/OpenWater";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { LIMBS } from "../gore/figureCutter";
import { defineGoreSprites } from "../gore/goreSprites";
import { CasualtyReader, type Soldier } from "../gore/readCasualty";
import { LimbPieces } from "../gore/LimbPieces";
import { SoldierArt, type Look } from "../gore/SoldierArt";
/** The owner of a ship as far as it matters here. */
type Owner = Soldier["owner"] & { country?: { side?: SideType } };
/** Finds out what the crew of a ship looks like: soldiers of its side in the colour of its owner. */
export class CrewReader {
    private reader: CasualtyReader;
    constructor(private world: VfxWorld, ground: GroundModel) {
        this.reader = new CasualtyReader(world, ground);
    }
    /** Undefined for owners without soldiers of their own. */
    read(owner: Owner | undefined): Look | undefined {
        const { rules, art } = this.world.game ?? {};
        const { alliedCrew, sovietCrew, thirdCrew } = rules?.general?.crew ?? {};
        const side = owner?.country?.side;
        const name = side === SideType.GDI ? alliedCrew : side === SideType.Nod ? sovietCrew : side === SideType.ThirdSide ? thirdCrew : undefined;
        return name && rules.hasObject(name, ObjectType.Infantry)
            ? this.reader.readLook({ name, owner, rules: rules.getObject(name, ObjectType.Infantry), art: art.getObject(name, ObjectType.Infantry) } as Soldier)
            : undefined;
    }
}
/** What becomes of the people on a ship. Nothing of it is shown without the option for blood. */
export class Crew {
    private art: SoldierArt;
    private drop: ParticleType;
    private types = new Map<string, BodyType>();
    private models: LimbPieces;
    constructor(private ctx: VfxContext) {
        this.models = new LimbPieces(ctx);
        this.art = new SoldierArt(ctx.sprites, ctx.palette);
        this.drop = new ParticleType({
            sprite: defineGoreSprites(ctx.sprites).drop, palettes: [ctx.palette.row("blood")], life: [1.2, 1.8], gravity: 1300, drag: 0.5,
            wind: 0.2, streak: true, ground: GroundRule.Die, nearer: 3, animation: Animation.Life,
        });
    }
    /**
     * An explosion throws them off the ship.
     * @param torn How many of them it tears to pieces
     * @param wide World units around the place where they stood
     */
    throwOut(look: Look, count: number, torn: number, x: number, y: number, z: number, wide: number, speed: number, rise: number): void {
        const { ctx, art } = this;
        const { random } = ctx;
        if (!ctx.source.settings.gore.value) {
            return;
        }
        const body = art.lying(look);
        const limbs = art.limbs(look);
        const whole = this.getType(body.sprite.name, () => new BodyType({
            sprite: body.sprite, afloat: art.afloat(body), palette: body.palette, radius: 24, weight: 0.8, bounce: 0.15, friction: 0.7,
            floats: true, isFlesh: true,
        }));
        const part = this.getType(limbs.sprite.name, () => new BodyType({
            sprite: limbs.sprite, palette: limbs.palette, radius: 13, weight: 0.7, bounce: 0.2, friction: 0.55, floats: true, isFlesh: true,
            trail: { type: this.drop, perSecond: 12, seconds: 0.9 },
        }));
        for (let i = 0; i < count + torn; i++) {
            const angle = random.next() * Math.PI * 2;
            const out = speed * random.range(0.3, 1);
            const fromX = x + random.spread(wide);
            const fromZ = z + random.spread(wide);
            if (i < count) {
                ctx.bodies.spawn(whole, fromX, y, fromZ, Math.cos(angle) * out, rise * random.range(0.6, 1), Math.sin(angle) * out,
                    random.int(0, body.sprite.variants - 1), body.palette, this.models.makePart(look.name, random.chance(0.5) ? "limp" : "limp2", look.owner));
                continue;
            }
            for (let n = 0; n < 3; n++) {
                const limb = random.int(0, LIMBS - 1);
                ctx.bodies.spawn(part, fromX, y, fromZ, Math.cos(angle) * out + random.spread(80), rise * random.range(0.7, 1.25),
                    Math.sin(angle) * out + random.spread(80), limb, limbs.palette, this.models.make(look.name, limb, look.owner, false, true));
            }
            ctx.water.spill(Film.Blood, fromX, fromZ, 0.5);
        }
    }
    private getType(name: string, create: () => BodyType): BodyType {
        const type = this.types.get(name) ?? create();
        this.types.set(name, type);
        return type;
    }
}
