import { EffectsQuality, type QualityProfile } from '@/performance/quality/VisualQuality';
import type { Groundworks, Plot } from '../../ground/SiteGround';
import type { PaletteTexture } from '../../material/PaletteTexture';
import type { Figure } from '../../model/Figure';
import type { FigureField } from '../../model/FigureField';
import type { LoadedModel } from '../../model/ModelLibrary';
import type { ViewUniforms } from '../../pipeline/ViewUniforms';
import type { Side } from './members';
import { Site, type SiteDetail } from './Site';
import { SitePieces } from './SitePieces';
import { continuePlan, createPlan, createVehiclePlan, createWallPlan, findSide, type SitePlan } from './SitePlan';
import { Unfolding } from './Unfolding';
import { Wreckage } from './Wreckage';
/** Milliseconds per picture for finding out how a building is put together, and the share of the time that slow computers may take for it. */
const PLANNING = 3;
const PLANNING_SHARE = 0.12;
const USUAL_TICKS = 54;
/** What is to be done. */
export interface Order {
    /** Side of who builds it. */
    owner: Side;
    plot: Plot;
    kind: 'house' | 'harbour' | 'wall';
    /** It is taken down. */
    isLeaving: boolean;
}
/** Everything that is being built or taken down. Costs nothing as long as nobody builds. */
export class Sites implements Groundworks {
    readonly pieces: SitePieces;
    /** Ticks from the first to the last moment of a construction. */
    ticks = USUAL_TICKS;
    private readonly detail: SiteDetail = { hasScaffold: true, hasBlocks: true };
    private readonly plans = new WeakMap<LoadedModel, Partial<Record<Side, SitePlan>>>();
    /** Plans that are not complete yet. */
    private readonly unfinished: SitePlan[] = [];
    private readonly open = new Map<Figure, Site>();
    private wrecks: Wreckage[] = [];
    /** Where a finished building stood until this frame. */
    private readonly gone: Plot[] = [];
    constructor(private readonly figures: FigureField, palette: PaletteTexture, uniforms: ViewUniforms) {
        this.pieces = new SitePieces(palette, uniforms);
    }
    set quality({ tier }: QualityProfile) {
        this.detail.hasBlocks = tier >= EffectsQuality.Low;
        this.detail.hasScaffold = tier >= EffectsQuality.Medium;
    }
    begin(figure: Figure, { owner, plot, kind, isLeaving }: Order): Site {
        const { model } = figure, side = findSide(model.name, owner);
        const plan = this.findPlan(model, side, () => (kind === 'wall' ? createWallPlan(model, side) : createPlan(model, side, kind === 'harbour')));
        const site = new Site(figure, plan, this.pieces, this.detail, plot, isLeaving);
        this.open.set(figure, site);
        return site;
    }
    /** @param vehicle Figure of the vehicle that the yard comes out of or goes into. It belongs to the site from now on */
    unfold(vehicle: Figure, side: Side): Unfolding {
        const { model, scale } = vehicle, plan = this.findPlan(model, side, () => createVehiclePlan(model, side, scale));
        return new Unfolding(new Site(vehicle, plan, this.pieces, this.detail), this.pieces);
    }
    /** The building or vehicle is complete, or gone. */
    end(figure: Figure): void {
        this.open.delete(figure);
        this.figures.sites.release(figure);
    }
    /** It was destroyed before it was finished. Call it before `end()`. */
    wreck(site: Site): void {
        const { figure: { place }, plan: { box } } = site;
        const wreck = new Wreckage(place.x + (box.x0 + box.x1) / 2, place.z + (box.z0 + box.z1) / 2, place.y);
        site.fall(wreck);
        this.wrecks.push(wreck);
    }
    find(figure: Figure): Site | undefined {
        return this.open.get(figure);
    }
    /** A finished building was destroyed: the earth around it is as bare as on a site. */
    leave(plot: Plot): void {
        this.gone.push(plot);
    }
    forEachPlot(visit: (plot: Plot, floor: number, dug: number, isGone: boolean) => void): void {
        if (this.open.size) {
            this.open.forEach(({ plot, plan, floor, dug }) => plot && !plan.isAfloat && visit(plot, floor, dug, false));
        }
        while (this.gone.length) {
            visit(this.gone.pop()!, 0, 1, true);
        }
    }
    startFrame(): void {
        this.pieces.begin();
    }
    /** All sites have shown what they have. @param dt Seconds since the last frame */
    endFrame(dt: number): void {
        if (this.wrecks.length) {
            this.wrecks = this.wrecks.filter((wreck) => wreck.show(dt, this.pieces));
        }
        if (this.unfinished.length) {
            const until = now() + Math.max(PLANNING, dt * 1000 * PLANNING_SHARE);
            while (this.unfinished.length && now() < until && continuePlan(this.unfinished[0], until - now(), now)) {
                this.unfinished.shift();
            }
        }
        this.pieces.end();
    }
    dispose(): void {
        this.pieces.dispose();
    }
    private findPlan(model: LoadedModel, side: Side, create: () => SitePlan): SitePlan {
        let known = this.plans.get(model);
        if (!known) {
            this.plans.set(model, (known = {}));
        }
        let plan = known[side];
        if (!plan) {
            known[side] = plan = create();
            this.unfinished.push(plan);
        }
        return plan;
    }
}
const now = (): number => performance.now();
