import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { FallingPlates } from "./FallingPlates";
import { FieldFx } from "./FieldFx";
import { DustBank, DustKind, IronDust } from "./IronDust";
/** Fields that can be seen at the same time: of strikes, and of buildings. A new one takes the place of the oldest. */
const STRIKES = 2;
const COILS = 2;
/** Plates by quality level, from Auto to Ultra. */
const PLATES = [0, 0, 160, 420, 900, 1600];
/** One magnetic field: the iron that it moves, and its light. */
export interface Field {
    readonly dust: IronDust;
    readonly light: FieldFx;
}
/** Things of our own in the 3D view. They come and go with it. */
export class IronStage {
    private view?: typeof viewFrame.stage;
    private bank?: DustBank;
    private fields: Field[] = [];
    private nextStrike = 0;
    orbit?: IronDust;
    plates?: FallingPlates;
    constructor(private readonly ctx: VfxContext) { }
    /** Call it once per frame. @returns False in the classic view */
    follow(): boolean {
        const { stage } = viewFrame;
        if (stage !== this.view) {
            this.dispose();
            this.view = stage;
        }
        return !!stage;
    }
    /** Makes everything and has the shaders built, some time before it is needed. */
    prepare(): void {
        const { view, ctx } = this, { surfaces } = viewFrame;
        if (this.bank || !view || !surfaces) {
            return;
        }
        const bank = this.bank = new DustBank(ctx.random), { uniforms, solids, lightState } = view;
        for (let i = 0; i < STRIKES + COILS; i++) {
            const isCoil = i >= STRIKES, dust = new IronDust(bank, isCoil ? DustKind.Coils : DustKind.Strike, uniforms);
            const light = new FieldFx(dust.place, dust.floor, isCoil, uniforms, lightState, surfaces);
            solids.add(dust.mesh);
            light.addTo(view);
            light.hide();
            this.fields.push({ dust, light });
        }
        this.orbit = new IronDust(bank, DustKind.Orbit, uniforms);
        solids.add(this.orbit.mesh);
        const plates = PLATES[ctx.quality.tier];
        if (plates) {
            this.plates = new FallingPlates(plates, uniforms);
            solids.add(this.plates.mesh);
        }
        view.prepareShaders();
    }
    /** For the next strike. */
    takeStrike(): Field | undefined {
        this.prepare();
        const field = this.fields[this.nextStrike];
        this.nextStrike = (this.nextStrike + 1) % STRIKES;
        return field;
    }
    /** @param number Of the building, from 0 */
    getCoils(number: number): Field | undefined {
        return number < COILS ? this.fields[STRIKES + number] : undefined;
    }
    get coils(): number {
        return this.fields.length ? COILS : 0;
    }
    /** Another number of plates fits another level. */
    applyQuality(): void {
        if (this.bank && this.view) {
            this.plates?.dispose();
            const plates = PLATES[this.ctx.quality.tier];
            this.plates = plates ? new FallingPlates(plates, this.view.uniforms) : undefined;
            if (this.plates) {
                this.view.solids.add(this.plates.mesh);
            }
        }
    }
    dispose(): void {
        const { fields, orbit } = this;
        fields.forEach(({ dust, light }) => {
            dust.dispose(true);
            light.dispose();
        });
        orbit?.dispose(false);
        this.plates?.dispose();
        this.fields = [];
        this.orbit = this.plates = this.bank = this.view = undefined;
        this.nextStrike = 0;
    }
}
