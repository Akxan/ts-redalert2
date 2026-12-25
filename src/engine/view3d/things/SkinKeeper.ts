import type { Vector3, Vector3Like } from 'three';
import type { RenderableManager } from '@/engine/RenderableManager';
import type { ModelSource, Whirl } from '@/engine/vfx/core/ModelPlaces';
import { Coords } from '@/game/Coords';
import type { QualityProfile } from '@/performance/quality/VisualQuality';
import type { Outfit } from '../garrison/Outfit';
import type { Figure } from '../model/Figure';
import type { LoadedModel } from '../model/ModelLibrary';
import { AircraftSkin } from './AircraftSkin';
import type { Body } from './Body';
import { BoulderSkin } from './BoulderSkin';
import { BuildingSkin } from './BuildingSkin';
import { Cover } from './Cover';
import { DrillSkin } from './DrillSkin';
import { hash } from './hash';
import { findMuzzle, findWindow } from './muzzles';
import { OreSkin } from './OreSkin';
import { PersonSkin } from './PersonSkin';
import { Remains } from './Remains';
import { OverlaySkin, TreeSkin, type PictureLayer } from './ScenerySkin';
import { ShotSkin } from './ShotSkin';
import type { Site } from './site/Site';
import type { Moment, Skin, Wardrobe } from './Skin';
import type { SolidStage } from './StoneField';
import { VehicleSkin } from './VehicleSkin';
const TILE = Coords.LEPTONS_PER_TILE;
/** Cells between a vehicle and the corner of the yard that it becomes. */
const NEAR = 4;
/** The layers of the map whose pictures give way to models. */
export interface MapLayers {
    terrainLayer?: PictureLayer;
    overlayLayer?: PictureLayer;
}
/** Gives everything the match puts on the map a model, and takes it away again. */
export class SkinKeeper implements ModelSource {
    /** By the thing of the classic view that they stand for. */
    private readonly skins = new Map<unknown, Skin>();
    private readonly skinsByThing = new Map<unknown, Skin>();
    /** What has left the map last, and the model that stood for it. */
    private gone?: { readonly thing: unknown; readonly figure?: Figure };
    private readonly remains: Remains;
    /** Construction vehicles that have gone in this tick: their yards are put up out of them. */
    private readonly parked: { figure: Figure; into: string }[] = [];
    private readonly stop: () => void;
    private tick = 0;
    constructor(private readonly wardrobe: Wardrobe, renderables: RenderableManager, private readonly layers: MapLayers) {
        this.remains = new Remains(wardrobe.figures, wardrobe.press, wardrobe.terrain, wardrobe.ground);
        renderables.locateMuzzle = (shooter, muzzle, isMissile) => {
            try {
                return this.locateMuzzle(shooter, muzzle, isMissile);
            }
            catch (error) {
                console.error('Shots start where the match has them', error);
                renderables.locateMuzzle = undefined;
                return false;
            }
        };
        const stop = renderables.observe({
            created: (thing, drawn) => {
                const skin = this.create(thing, drawn);
                if (skin) {
                    this.skins.set(drawn, skin);
                    this.skinsByThing.set(thing, skin);
                }
                if (skin instanceof BuildingSkin) {
                    this.unfold(thing, skin);
                }
            },
            removed: (thing, drawn) => {
                const skin = this.skins.get(drawn);
                // What dies far away may not have been looked after for some frames.
                skin?.wake?.();
                if (skin instanceof VehicleSkin && thing.rules.deploysInto && !thing.isDestroyed) {
                    const figure = skin.release();
                    figure && this.parked.push({ figure, into: thing.rules.deploysInto });
                }
                this.gone = { thing, figure: skin?.model };
                skin?.dispose();
                this.skins.delete(drawn);
                if (this.skinsByThing.get(thing) === skin) {
                    this.skinsByThing.delete(thing);
                }
            },
        });
        this.stop = () => {
            stop();
            renderables.locateMuzzle = undefined;
        };
    }
    set quality(profile: QualityProfile) {
        this.remains.quality = profile;
    }
    get isSimple(): boolean {
        return this.wardrobe.figures.simple;
    }
    get stage(): SolidStage {
        return this.wardrobe.figures;
    }
    find(thing: object): Figure | undefined {
        return this.skinsByThing.get(thing)?.model;
    }
    findGone(thing: object): Figure | undefined {
        return this.gone?.thing === thing ? this.gone.figure : undefined;
    }
    make(name: string, color?: number): Figure | undefined {
        return this.wardrobe.make(name, color);
    }
    takeBody(thing: object): Body | undefined {
        const skin = this.skinsByThing.get(thing);
        return skin instanceof PersonSkin ? skin.release() : undefined;
    }
    findSite(thing: object): Site | undefined {
        const skin = this.skinsByThing.get(thing);
        return skin instanceof BuildingSkin ? skin.work.site : undefined;
    }
    makeBody(name: string, color: number | undefined, angle: number): Body | undefined {
        const { wardrobe } = this, figure = wardrobe.make(name, color);
        figure?.face(angle);
        return figure && { figure, angle, cover: new Cover(wardrobe.climate, false), press: wardrobe.press };
    }
    furnish(building: object, outfit?: Outfit): boolean {
        const skin = this.skinsByThing.get(building), isHouse = skin instanceof BuildingSkin;
        if (isHouse) {
            skin.outfit = outfit;
        }
        return isHouse;
    }
    remove(figure: Figure): void {
        this.wardrobe.figures.remove(figure);
    }
    get(name: string): LoadedModel | undefined {
        return this.wardrobe.find(name);
    }
    show(model: LoadedModel, color?: number): Figure {
        return this.wardrobe.figures.show(model, color);
    }
    forget(model: LoadedModel): void {
        this.wardrobe.figures.forget(model);
    }
    flatten(x: number, z: number, angle: number, halfLength: number, halfWidth: number): void {
        this.wardrobe.press.pressAlong(x, z, angle, halfLength, halfWidth);
    }
    expose(most?: number): Cover {
        return new Cover(this.wardrobe.climate, false, most);
    }
    whirl(whirl: Whirl): void {
        const { rotors, terrain } = this.wardrobe;
        rotors?.whirl(whirl, 1, (x, z) => terrain.reliefAt(x, z));
    }
    update(moment: Moment): void {
        this.tick = moment.tick;
        // They have not become a building.
        for (const { figure } of this.parked.splice(0)) {
            this.remove(figure);
        }
        for (const [drawn, skin] of this.skins) {
            try {
                skin.update(moment);
            }
            catch (error) {
                // One broken thing must not end the match for all others.
                console.error('A thing keeps its picture', error);
                this.skins.delete(drawn);
                skin.takeOff();
            }
        }
        this.remains.update(moment);
    }
    dispose(): void {
        this.stop();
        for (const skin of this.skins.values()) {
            skin.takeOff();
        }
        this.skins.clear();
        this.skinsByThing.clear();
        this.gone = undefined;
        this.remains.clear();
    }
    /** Looks for the vehicle that a new building has come out of. */
    private unfold({ name, tile }: any, skin: BuildingSkin): void {
        const { parked } = this;
        const at = parked.length ? parked.findIndex(({ figure: { place }, into }) => into === name && Math.hypot(place.x / TILE - tile.rx, place.z / TILE - tile.ry) < NEAR) : -1;
        if (at >= 0) {
            skin.work.unfoldFrom(parked[at].figure);
            parked.splice(at, 1);
        }
    }
    private locateMuzzle(shooter: any, muzzle: { x: number; y: number; z: number }, isMissile: boolean): boolean {
        const figure = this.find(shooter), end = figure && this.findShooter(figure, shooter, muzzle, isMissile);
        if (end) {
            muzzle.x = end.x;
            muzzle.y = end.y;
            muzzle.z = end.z;
        }
        return !!end;
    }
    /** A garrison fires out of its windows, a bunker out of the hole on the side of its target. */
    private findShooter(figure: Figure, shooter: any, muzzle: Readonly<Vector3Like>, isMissile: boolean): Vector3 | undefined {
        if (!shooter.isBuilding()) {
            return findMuzzle(figure, muzzle, isMissile);
        }
        const target = shooter.turretTrait ? undefined : shooter.attackTrait?.currentTarget?.getWorldCoords();
        if (shooter.garrisonTrait) {
            // Everybody who asks about one shot has to get the same window.
            const skin = this.skinsByThing.get(shooter), outfit = skin instanceof BuildingSkin ? skin.outfit : undefined;
            return target && (outfit?.findMuzzle(target) ?? findWindow(figure, target, hash(shooter.id, this.tick)));
        }
        return findMuzzle(figure, target ?? muzzle, isMissile, Infinity);
    }
    private create(thing: any, drawn: any): Skin | undefined {
        const { wardrobe, layers } = this;
        if (thing.isTechno() && thing.rules.isLightpost) {
            return undefined;
        }
        if (thing.isBuilding()) {
            return new BuildingSkin(wardrobe, thing, drawn);
        }
        if (thing.isInfantry()) {
            return new PersonSkin(wardrobe, thing, drawn, this.remains);
        }
        if (thing.isAircraft()) {
            return new AircraftSkin(wardrobe, thing, drawn);
        }
        if (thing.isVehicle()) {
            return new VehicleSkin(wardrobe, thing, drawn);
        }
        if (thing.isTerrain()) {
            return new (DrillSkin.fits(thing) ? DrillSkin : TreeSkin)(wardrobe, thing, drawn, layers.terrainLayer);
        }
        // Ore is shown by `OreStones`, `GemStones` and the painter of the land for all cells together.
        if (thing.isOverlay() && thing.isTiberium()) {
            return new OreSkin(wardrobe, thing, drawn, layers.overlayLayer);
        }
        if (thing.isOverlay() && !thing.rules.isRubble && !thing.isBridgePlaceholder()) {
            return new (thing.rules.isARock ? BoulderSkin : OverlaySkin)(wardrobe, thing, drawn, layers.overlayLayer);
        }
        if (thing.isProjectile()) {
            return new ShotSkin(wardrobe, thing, drawn);
        }
        return undefined;
    }
}
