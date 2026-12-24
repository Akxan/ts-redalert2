import * as THREE from 'three';
import { faceViewer, isTurned, placeUpright } from '../../gfx/facing';
import { Coords } from '../../../game/Coords';
import { SelectionLevel } from '../../../game/gameobject/selection/SelectionLevel';
import { PipColor } from '../../../game/type/PipColor';
import { ZoneType } from '../../../game/gameobject/unit/ZoneType';
import { HealthLevel } from '../../../game/gameobject/unit/HealthLevel';
import type { Palette } from '../../../data/Palette';
import { CompositeDisposable } from '../../../util/disposable/CompositeDisposable';
import { BufferGeometryUtils } from '../../gfx/BufferGeometryUtils';
import { BatchedMesh, BatchMode } from '../../gfx/batch/BatchedMesh';
import { LineStyle } from '../../gfx/pixel/PixelLines';
import { PixelRamps } from '../../gfx/pixel/PixelRamps';
import { reportFailure } from '../../gfx/pixel/reportFailure';
import { isUiMotionOn } from '../../gfx/pixel/UiMotion';
import { RallyPointFx } from '../fx/RallyPointFx';
import { FlyerHelperMode } from './unit/FlyerHelperMode';
import { DebugLabel } from './unit/DebugLabel';
import { HealthChip } from './pip/HealthChip';
import { idleUnits } from './pip/idleUnits';
import { PipMarks, type PipMarkSource } from './pip/PipMarks';
import { BUILDING_PIP_SPACING, CargoFrame, PipFrame, PipSprites } from './pip/PipSprites';
import { GROUP_BOX } from './pip/pipTextures';
import { ReloadMeter, type ReloadingObject } from './pip/ReloadMeter';
import { noteSelection } from './pip/selectionClock';
import { getStep } from './pip/stepped';
/** Height of the health bar above a unit in tile heights, and the same distance in screen pixels. */
const UNIT_BAR_ELEVATION = 2;
const UNIT_BAR_RISE = 30;
const UNIT_BAR_SHIFT = -1;
const HARVESTER_PIPS = 5;
const RELOAD_HEIGHT = 4;
const RELOAD_SEGMENT = 5;
/** A new selection frame closes in on its object: distance in pixels per step. */
const SNAP_OFFSETS = [7, 4, 2, 0];
const SNAP_TIME = 40;
const WARNING_INTERVAL = 320;
/** Height of the chevron that rises when a unit is promoted. */
const PROMOTION_RISE = [0, 4, 7, 9, 10, 10, 10, 10];
const PROMOTION_STEP = 90;
const PROMOTION_TIME = PROMOTION_RISE.length * PROMOTION_STEP;
/** Of the sign above a unit that does nothing, over its bar: pixels, how far it floats up and down, and how long that takes. */
const IDLE_RISE = 20;
const IDLE_FLOAT = 1.5;
const IDLE_TIME = 1800;
const ROOF_CORNERS = [[0, 0], [0, 1], [1, 1], [1, 0]];
const { amber, blue, ink, red, steel } = PixelRamps;
const colors = {
    own: new THREE.Color(steel[4]),
    ally: new THREE.Color(blue[5]),
    foe: new THREE.Color(red[5]),
    flash: new THREE.Color('#ffffff'),
    loss: new THREE.Color(red[4]),
    /** Next to red pips. */
    lateLoss: new THREE.Color(amber[3]),
    warning: new THREE.Color(red[2]),
    empty: new THREE.Color(ink[0]),
    reload: new THREE.Color(blue[4]),
    ready: new THREE.Color(blue[5]),
    promotion: new THREE.Color(amber[4]),
};
const cargoFrames: Partial<Record<PipColor, CargoFrame>> = {
    [PipColor.Blue]: CargoFrame.Blue,
    [PipColor.Red]: CargoFrame.Red,
    [PipColor.Yellow]: CargoFrame.Yellow,
};
const anchor = new THREE.Vector3();
const corner = new THREE.Vector3();
const lineEnd = new THREE.Vector3();
interface GameObject extends ReloadingObject {
    isBuilding(): boolean;
    isUnit(): boolean;
    isVehicle(): boolean;
    isAircraft(): boolean;
    isInfantry(): boolean;
    isDestroyed: boolean;
    isCrashing: boolean;
    isSpawned: boolean;
    name: string;
    veteranLevel?: number;
    debugLabel?: string;
    tileElevation: number;
    zone: ZoneType;
    owner: any;
    position: {
        worldPosition: THREE.Vector3;
    };
    tile: {
        occluded: boolean;
    };
    art: {
        height: number;
        isVoxel: boolean;
        canBeHidden: boolean;
        foundation: {
            width: number;
            height: number;
        };
    };
    rules: {
        consideredAircraft: boolean;
        missileSpawn: boolean;
        ammo?: number;
        factory?: string;
        storage?: number;
        passengers?: number;
        spawnsNumber?: number;
        maxNumberOccupants?: number;
        size: number;
        pip: PipColor;
    };
    healthTrait: {
        health: number;
        level: HealthLevel;
    };
    garrisonTrait?: {
        units: {
            length: number;
        };
    };
    rallyTrait?: {
        getRallyPoint(): RallyPoint | null | undefined;
    };
    autoRepairTrait?: {
        isDisabled(): boolean;
    };
    harvesterTrait?: {
        gems: number;
        ore: number;
    };
    transportTrait?: {
        units: GameObject[];
    };
    airSpawnTrait?: {
        availableSpawns: number;
    };
}
interface RallyPoint {
    rx: number;
    ry: number;
    z: number;
}
interface SelectionModel {
    getSelectionLevel(): SelectionLevel;
    getControlGroupNumber(): number | undefined;
}
interface AnimFactory {
    (name: string): any;
}
interface Viewer {
    isObserver?: boolean;
}
/** Health bar, cargo, group number, selection frame and the other signs that belong to one object. */
export class PipOverlay implements PipMarkSource {
    private sprites!: PipSprites;
    private rootObj?: THREE.Object3D;
    /** The middle of a building, around which its bar and signs turn with the view. */
    private pivot?: THREE.Vector3;
    private healthBar?: THREE.Object3D;
    private healthMesh!: THREE.Mesh;
    private roof?: number;
    private selectionBox?: THREE.Mesh;
    private pipsSprite?: THREE.Mesh;
    private controlGroupSprite?: THREE.Mesh;
    private primaryFactorySprite?: THREE.Mesh;
    private veteranIndicator?: THREE.Mesh;
    private rallyLine?: RallyPointFx;
    private repairWrench?: any;
    private idleSign?: THREE.Mesh;
    private flyHelper?: any;
    private behindAnim?: any;
    private debugLabel?: DebugLabel;
    private marks?: PipMarks;
    private hasMarks = false;
    private hasFailed = false;
    private readonly chip = new HealthChip();
    private readonly reloadMeter = new ReloadMeter();
    private maxHealthPips = 0;
    private healthPips = 0;
    private lastHealth?: number;
    private lastSelectionLevel?: SelectionLevel;
    private lastOwner?: any;
    private lastOwnerColorHex?: number;
    private lastPipsKey = 0;
    private lastControlGroupKey = -1;
    private lastPrimaryFactoryKey = -1;
    private lastRallyPoint?: RallyPoint;
    private lastRallyKey = -1;
    private lastRepairState = false;
    private lastVeteranLevel?: number;
    private lastDebugLabel?: string;
    private lastDebugLabelColorHex?: number;
    private selectionTime = 0;
    private promotionTime?: number;
    private markColor = colors.own;
    private isOwn = false;
    private readonly disposables = new CompositeDisposable();
    static clearCaches(): void {
        PipSprites.clear();
    }
    constructor(private readonly paradropRules: any, private readonly audioVisualRules: any, private readonly gameObject: GameObject, private readonly viewer: Viewer | {
        value?: Viewer;
    } | undefined, private readonly alliances: any, private readonly selectionModel: SelectionModel, private readonly imageFinder: any, private readonly palette: Palette, private readonly camera: THREE.Camera, private readonly strings: Map<string, string>, private readonly flyerHelperOpt: {
        value: FlyerHelperMode;
    }, private readonly hiddenObjectsOpt: {
        value: boolean;
    }, private readonly debugTextEnabled: {
        value: boolean;
    }, private readonly animFactory: AnimFactory, private readonly useSpriteBatching: boolean, private readonly useMeshInstancing: boolean) { }
    get3DObject(): THREE.Object3D | undefined {
        return this.rootObj;
    }
    create3DObject(): void {
        if (this.rootObj) {
            return;
        }
        const { gameObject } = this;
        const rootObj = new THREE.Object3D();
        rootObj.name = 'pip_overlay';
        rootObj.matrixAutoUpdate = false;
        this.rootObj = rootObj;
        this.sprites = PipSprites.acquire(this.imageFinder, this.palette, this.camera, this.audioVisualRules);
        this.maxHealthPips = gameObject.isBuilding()
            ? this.sprites.getMaxBuildingPips(gameObject.art.foundation.height)
            : this.sprites.getMaxUnitPips(gameObject.isInfantry());
        this.healthPips = this.countHealthPips();
        this.lastHealth = gameObject.healthTrait.health;
        this.healthBar = gameObject.isBuilding() ? this.createBuildingHealthBar() : this.createUnitHealthBar();
        rootObj.add(this.healthBar);
        if (gameObject.isBuilding()) {
            const { width, height } = gameObject.art.foundation;
            this.pivot = new THREE.Vector3(width / 2, 0, height / 2).multiplyScalar(Coords.getWorldTileSize());
            return;
        }
        if (gameObject.art.isVoxel &&
            (gameObject.rules.consideredAircraft || gameObject.isAircraft()) &&
            !gameObject.rules.missileSpawn) {
            this.flyHelper = this.animFactory(this.audioVisualRules.flyerHelper);
            this.flyHelper.create3DObject();
            rootObj.add(this.flyHelper.get3DObject());
        }
        if (gameObject.isUnit()) {
            this.behindAnim = this.animFactory(this.audioVisualRules.behind);
            this.behindAnim.setRenderOrder(999995);
        }
    }
    onCreate(effectManager: any): void {
        if (this.gameObject.isBuilding() && this.gameObject.rallyTrait) {
            const rallyLine = new RallyPointFx(new THREE.Vector3(), new THREE.Vector3(), new THREE.Color(), 999999);
            rallyLine.visible = false;
            effectManager.addEffect(rallyLine);
            this.rallyLine = rallyLine;
            this.disposables.add(() => rallyLine.remove(), rallyLine);
        }
    }
    private countHealthPips(): number {
        return Math.max(1, Math.floor((this.gameObject.healthTrait.health / 100) * this.maxHealthPips));
    }
    private getHealthGeometry(): THREE.BufferGeometry {
        const { art, healthTrait } = this.gameObject;
        return this.gameObject.isBuilding()
            ? this.sprites.getBuildingHealth(art.foundation.height, this.healthPips, healthTrait.health)
            : this.sprites.getUnitHealth(this.gameObject.isInfantry(), this.healthPips);
    }
    private createSprite(geometry: THREE.BufferGeometry, material: THREE.Material, renderOrder: number): THREE.Mesh {
        const mesh = this.useSpriteBatching
            ? new BatchedMesh(geometry, material, BatchMode.Merging)
            : new THREE.Mesh(geometry, material);
        mesh.matrixAutoUpdate = false;
        mesh.renderOrder = renderOrder;
        return mesh;
    }
    private createBuildingHealthBar(): THREE.Object3D {
        const geometry = this.getHealthGeometry();
        const { material } = this.sprites;
        const mesh = this.useMeshInstancing ? new BatchedMesh(geometry, material, BatchMode.Instancing) : new THREE.Mesh(geometry, material);
        mesh.matrixAutoUpdate = false;
        mesh.renderOrder = 999999;
        this.healthMesh = mesh;
        this.raiseBuildingBar();
        return mesh;
    }
    /** @param height Of the roof of a building in world units, where a model has it. Undefined: where the pictures have it */
    setRoof(height?: number): void {
        if (height !== this.roof) {
            this.roof = height;
            this.lastControlGroupKey = -1;
            if (this.rootObj) {
                this.raiseBuildingBar();
            }
        }
    }
    private get roofHeight(): number {
        return this.roof ?? Coords.tileHeightToWorld(this.gameObject.art.height);
    }
    private raiseBuildingBar(): void {
        const { healthMesh } = this;
        healthMesh.position.y = this.roofHeight || Coords.tileHeightToWorld(0.5);
        healthMesh.updateMatrix();
    }
    private createUnitHealthBar(): THREE.Object3D {
        const { sprites } = this;
        const isInfantry = this.gameObject.isInfantry();
        const wrapper = new THREE.Object3D();
        wrapper.matrixAutoUpdate = false;
        const shift = Coords.screenDistanceToWorld(UNIT_BAR_SHIFT, 0);
        wrapper.position.set(shift.x, Coords.tileHeightToWorld(UNIT_BAR_ELEVATION), shift.y);
        wrapper.updateMatrix();
        this.selectionBox = this.createSprite(sprites.getUnitBorder(isInfantry), sprites.material, 999997);
        this.healthMesh = this.createSprite(this.getHealthGeometry(), sprites.getUnitHealthMaterial(isInfantry), 999998);
        wrapper.add(this.selectionBox, this.healthMesh);
        return wrapper;
    }
    private getViewer(): Viewer | undefined {
        const { viewer } = this;
        return viewer && 'value' in viewer ? viewer.value : viewer as Viewer | undefined;
    }
    private isHiddenFromViewer(): boolean {
        const viewer = this.getViewer();
        return !!viewer && !viewer.isObserver && this.gameObject.owner !== viewer && !this.alliances.areAllied(this.gameObject.owner, viewer);
    }
    update(now: number): void {
        if (this.hasFailed) {
            return;
        }
        try {
            this.updateParts(now);
        }
        catch (error) {
            this.hasFailed = true;
            this.rootObj!.visible = false;
            // Clears the marks away as well.
            this.marks?.request(this, now);
            reportFailure('Unit overlay', error);
        }
    }
    private updateParts(now: number): void {
        const { gameObject } = this;
        faceViewer(this.rootObj!, this.pivot);
        if (gameObject.isDestroyed || gameObject.isCrashing) {
            this.rootObj!.visible = false;
            this.requestMarks(now, false);
            return;
        }
        const selectionLevel = this.selectionModel.getSelectionLevel();
        const isShown = selectionLevel >= SelectionLevel.Hover;
        if (selectionLevel !== this.lastSelectionLevel) {
            this.applySelectionLevel(selectionLevel, now);
        }
        if (isShown) {
            this.updateShownParts(selectionLevel, now);
        }
        if (gameObject.isBuilding()) {
            this.updateRepairWrench(now);
        }
        else {
            this.updateVeteranIndicator(now);
            this.updateIdleSign(now);
        }
        this.updateFlyerHelper(selectionLevel, now);
        this.updateBehindAnim(now);
        this.updateDebugLabel();
        this.requestMarks(now, isShown || this.promotionTime !== undefined);
    }
    private applySelectionLevel(selectionLevel: SelectionLevel, now: number): void {
        const previous = this.lastSelectionLevel ?? SelectionLevel.None;
        const isShown = selectionLevel >= SelectionLevel.Hover;
        const isSelected = selectionLevel >= SelectionLevel.Selected;
        this.lastSelectionLevel = selectionLevel;
        if (previous < SelectionLevel.Hover) {
            // What happened while the bar was hidden is no news any more.
            this.chip.stop();
            this.reloadMeter.reset();
            this.lastHealth = undefined;
        }
        if (isSelected && previous < SelectionLevel.Selected) {
            this.selectionTime = now;
            noteSelection(now);
        }
        for (const part of [this.healthBar, this.pipsSprite, this.controlGroupSprite]) {
            if (part) {
                part.visible = isShown;
            }
        }
        for (const part of [this.selectionBox, this.primaryFactorySprite]) {
            if (part) {
                part.visible = isSelected;
            }
        }
        if (this.rallyLine && !isSelected) {
            this.rallyLine.visible = false;
        }
    }
    private updateShownParts(selectionLevel: SelectionLevel, now: number): void {
        const { gameObject } = this;
        const colorHex: number = gameObject.owner.color.asHex();
        if (this.lastOwner !== gameObject.owner || this.lastOwnerColorHex !== colorHex) {
            this.lastOwner = gameObject.owner;
            this.lastOwnerColorHex = colorHex;
        }
        this.updateRelation();
        this.updateHealth(now);
        this.updatePips();
        this.updateControlGroup(colorHex);
        if (selectionLevel >= SelectionLevel.Selected) {
            this.updatePrimaryFactory(colorHex);
            this.updateRallyLine(colorHex);
        }
    }
    private updateRelation(): void {
        const viewer = this.getViewer();
        this.isOwn = !!viewer && !viewer.isObserver && this.gameObject.owner === viewer;
        if (this.isOwn || !viewer || viewer.isObserver) {
            this.markColor = colors.own;
        }
        else {
            this.markColor = this.isHiddenFromViewer() ? colors.foe : colors.ally;
        }
    }
    private updateHealth(now: number): void {
        const { health } = this.gameObject.healthTrait;
        if (health === this.lastHealth) {
            return;
        }
        const previousPips = this.healthPips;
        this.healthPips = this.countHealthPips();
        if (this.lastHealth !== undefined && this.healthPips < previousPips) {
            this.chip.hit(previousPips, now);
        }
        this.lastHealth = health;
        this.healthMesh.geometry = this.getHealthGeometry();
    }
    /** Swaps a sprite with a geometry of its own. */
    private replaceSprite(previous: THREE.Mesh | undefined, next: THREE.Mesh | undefined): THREE.Mesh | undefined {
        if (previous) {
            this.rootObj!.remove(previous);
            previous.geometry.dispose();
        }
        if (next) {
            this.rootObj!.add(next);
        }
        return next;
    }
    private updatePips(): void {
        const key = this.isHiddenFromViewer() ? 0 : this.computePipsKey();
        if (key !== this.lastPipsKey) {
            this.lastPipsKey = key;
            this.pipsSprite = this.replaceSprite(this.pipsSprite, key ? this.createPipsSprite() : undefined);
        }
    }
    /** Changes whenever the pips look different, 0 without pips. */
    private computePipsKey(): number {
        const { gameObject } = this;
        const { rules } = gameObject;
        if (gameObject.isBuilding()) {
            return gameObject.garrisonTrait?.units.length ?? 0;
        }
        if (gameObject.isVehicle()) {
            if (gameObject.harvesterTrait && rules.storage! > 0) {
                const { gems, ore } = gameObject.harvesterTrait;
                return 1 + this.countCargoPips(gems) * (HARVESTER_PIPS + 1) + this.countCargoPips(ore);
            }
            if (gameObject.transportTrait && rules.passengers! > 0) {
                let key = 1;
                for (const unit of gameObject.transportTrait.units) {
                    key = (key * 31 + unit.rules.size * 16 + unit.rules.pip * 2 + Number(unit.isVehicle())) % 0xffffff + 1;
                }
                return key;
            }
            return gameObject.airSpawnTrait && rules.spawnsNumber ? 1 + gameObject.airSpawnTrait.availableSpawns : 0;
        }
        return gameObject.isAircraft() && gameObject.ammo !== undefined && gameObject.name !== this.paradropRules.paradropPlane && !rules.missileSpawn
            ? 1 + gameObject.ammo
            : 0;
    }
    private countCargoPips(amount: number): number {
        return Math.floor((amount / this.gameObject.rules.storage!) * HARVESTER_PIPS);
    }
    private createPipsSprite(): THREE.Mesh | undefined {
        const { gameObject } = this;
        const { rules } = gameObject;
        if (gameObject.isBuilding()) {
            return this.createOccupationSprite(gameObject.garrisonTrait!.units.length);
        }
        if (gameObject.isAircraft()) {
            const ammo = gameObject.ammo!;
            const frames = new Array<CargoFrame>(Math.max(ammo, rules.ammo ?? 0)).fill(CargoFrame.NoAmmo).fill(CargoFrame.Ammo, 0, ammo);
            return this.createCargoSprite(frames, CargoFrame.NoAmmo);
        }
        const frames: CargoFrame[] = [];
        let slots = 0;
        if (gameObject.harvesterTrait) {
            slots = HARVESTER_PIPS;
            frames.push(...new Array(this.countCargoPips(gameObject.harvesterTrait.gems)).fill(CargoFrame.Blue));
            frames.push(...new Array(this.countCargoPips(gameObject.harvesterTrait.ore)).fill(CargoFrame.Yellow));
        }
        else if (gameObject.transportTrait) {
            slots = rules.passengers!;
            for (const unit of gameObject.transportTrait.units) {
                const isVehicle = unit.isVehicle();
                for (let i = 0; i < unit.rules.size; i++) {
                    const color = isVehicle ? (i ? PipColor.Red : PipColor.Blue) : unit.rules.pip;
                    frames.push(cargoFrames[color] ?? CargoFrame.Green);
                }
            }
        }
        else if (gameObject.airSpawnTrait) {
            slots = rules.spawnsNumber!;
            frames.push(...new Array(gameObject.airSpawnTrait.availableSpawns).fill(CargoFrame.Yellow));
        }
        for (let i = 0; i < slots; i++) {
            frames[i] ??= CargoFrame.Empty;
        }
        return this.createCargoSprite(frames.slice(0, slots), CargoFrame.Empty);
    }
    private createCargoSprite(frames: CargoFrame[], sizeFrame: CargoFrame): THREE.Mesh | undefined {
        if (!frames.length) {
            return undefined;
        }
        const { sprites } = this;
        const { width, height } = sprites.cargo.getImage(sizeFrame);
        const left = -Math.floor(sprites.getUnitBarImage(this.gameObject.isInfantry()).width / 2);
        const parts = frames.map((frame, i) => {
            const offset = Coords.screenDistanceToWorld(left + width * (i + 0.5), Math.floor(height / 2) + 3);
            return sprites.getCargoPip(frame).clone().translate(offset.x, 0, offset.y);
        });
        return this.createSprite(BufferGeometryUtils.mergeBufferGeometries(parts), sprites.material, 999996);
    }
    private createOccupationSprite(occupants: number): THREE.Mesh {
        const { sprites } = this;
        const { art, rules } = this.gameObject;
        const parts: THREE.BufferGeometry[] = [];
        for (let i = 1; i <= Math.max(occupants, rules.maxNumberOccupants!); i++) {
            parts.push(sprites.getPip(i <= occupants ? PipFrame.TakenSlot : PipFrame.FreeSlot).clone().translate(BUILDING_PIP_SPACING * (i + 0.5), 0, art.foundation.height * Coords.getWorldTileSize()));
        }
        return this.createSprite(BufferGeometryUtils.mergeBufferGeometries(parts), sprites.material, 999999);
    }
    private updateControlGroup(colorHex: number): void {
        const group = this.selectionModel.getControlGroupNumber();
        const key = group === undefined ? -1 : group * 0x1000000 + colorHex;
        if (key === this.lastControlGroupKey) {
            return;
        }
        this.lastControlGroupKey = key;
        this.controlGroupSprite = this.replaceSprite(this.controlGroupSprite, group === undefined ? undefined : this.createControlGroupSprite(group));
    }
    private createControlGroupSprite(group: number): THREE.Mesh {
        const { gameObject, sprites } = this;
        const material = sprites.getGroupMaterial(gameObject.owner.color.asHexString());
        const sprite = this.createSprite(sprites.createGroupGeometry(group, material.map!), material, 999996);
        if (gameObject.isBuilding()) {
            sprite.position.set(1, this.roofHeight - Coords.tileHeightToWorld(0.5), Coords.getWorldTileSize() * gameObject.art.foundation.height);
        }
        else {
            const isInfantry = gameObject.isInfantry();
            const barWidth = sprites.getUnitBarImage(isInfantry).width;
            const barHeight = sprites.borders.height;
            const offset = isInfantry
                ? Coords.screenDistanceToWorld(-(GROUP_BOX.width + barWidth / 2 + 1), -barHeight / 2)
                : Coords.screenDistanceToWorld(-barWidth / 2 + UNIT_BAR_SHIFT, barHeight / 2 + RELOAD_HEIGHT);
            sprite.position.set(offset.x, this.healthBar!.position.y, offset.y);
        }
        sprite.updateMatrix();
        return sprite;
    }
    private updatePrimaryFactory(colorHex: number): void {
        const { gameObject } = this;
        const isPrimary = gameObject.isBuilding() &&
            !!gameObject.rules.factory &&
            gameObject.owner.production?.getPrimaryFactory(gameObject.rules.factory) === gameObject &&
            !this.isHiddenFromViewer();
        const key = isPrimary ? colorHex : -1;
        if (key === this.lastPrimaryFactoryKey) {
            return;
        }
        this.lastPrimaryFactoryKey = key;
        this.primaryFactorySprite = this.replaceSprite(this.primaryFactorySprite, isPrimary ? this.createPrimaryFactorySprite() : undefined);
    }
    private createPrimaryFactorySprite(): THREE.Mesh {
        const material = this.sprites.getTextMaterial(this.strings.get('TXT_PRIMARY') ?? '', this.gameObject.owner.color.asHexString());
        return this.createSprite(this.sprites.createLabelGeometry(material.map!), material, 999999);
    }
    private updateRallyLine(colorHex: number): void {
        const { gameObject, rallyLine } = this;
        if (!rallyLine) {
            return;
        }
        const rallyPoint = this.isHiddenFromViewer() ? undefined : gameObject.rallyTrait?.getRallyPoint() ?? undefined;
        rallyLine.visible = !!rallyPoint;
        if (rallyPoint && (rallyPoint !== this.lastRallyPoint || colorHex !== this.lastRallyKey)) {
            rallyLine.sourcePos = gameObject.position.worldPosition;
            rallyLine.targetPos = Coords.tile3dToWorld(rallyPoint.rx + 0.5, rallyPoint.ry + 0.5, rallyPoint.z);
            rallyLine.color = new THREE.Color(colorHex);
            rallyLine.needsUpdate = true;
        }
        this.lastRallyPoint = rallyPoint;
        this.lastRallyKey = colorHex;
    }
    private updateRepairWrench(now: number): void {
        const isRepairing = !this.gameObject.autoRepairTrait?.isDisabled();
        if (isRepairing !== this.lastRepairState) {
            this.lastRepairState = isRepairing;
            if (isRepairing) {
                this.repairWrench = this.animFactory('WRENCH');
                this.repairWrench.setRenderOrder(999998);
                this.repairWrench.create3DObject();
                this.rootObj!.add(this.repairWrench.get3DObject());
            }
            else {
                this.rootObj!.remove(this.repairWrench.get3DObject());
                this.repairWrench.dispose();
                this.repairWrench = undefined;
            }
        }
        this.repairWrench?.update(now);
    }
    private updateVeteranIndicator(now: number): void {
        const level = this.gameObject.veteranLevel ?? 0;
        if (level === this.lastVeteranLevel) {
            return;
        }
        if (this.lastVeteranLevel !== undefined && level > this.lastVeteranLevel && isUiMotionOn()) {
            this.promotionTime = now;
        }
        this.lastVeteranLevel = level;
        if (this.veteranIndicator) {
            this.rootObj!.remove(this.veteranIndicator);
            this.veteranIndicator = undefined;
        }
        if (level) {
            const { sprites } = this;
            const barWidth = sprites.getUnitBarImage(this.gameObject.isInfantry()).width;
            const offset = Coords.screenDistanceToWorld(Math.floor(barWidth / 2) - Math.floor(sprites.pips.getImage(PipFrame.Veteran).width / 2), 0);
            this.veteranIndicator = this.createSprite(sprites.getPip(PipFrame.Veteran + level - 1), sprites.material, 999996);
            this.veteranIndicator.position.set(offset.x, 0, offset.y);
            this.veteranIndicator.updateMatrix();
            this.rootObj!.add(this.veteranIndicator);
        }
    }
    private updateIdleSign(now: number): void {
        const isIdle = idleUnits.has(this.gameObject);
        if (isIdle !== !!this.idleSign) {
            const material = this.sprites.getIdleMaterial();
            this.idleSign = this.replaceSprite(this.idleSign, isIdle ? this.createSprite(this.sprites.createLabelGeometry(material.map!), material, 999999) : undefined);
        }
        if (this.idleSign) {
            const float = isUiMotionOn() ? IDLE_FLOAT * Math.sin((now / IDLE_TIME) * 2 * Math.PI) : 0;
            const offset = Coords.screenDistanceToWorld(UNIT_BAR_SHIFT, -IDLE_RISE - float);
            this.idleSign.position.set(offset.x, this.healthBar!.position.y, offset.y);
            this.idleSign.updateMatrix();
        }
    }
    private updateFlyerHelper(selectionLevel: SelectionLevel, now: number): void {
        if (!this.flyHelper) {
            return;
        }
        const mode = this.flyerHelperOpt.value;
        const isShown = this.gameObject.zone === ZoneType.Air &&
            (mode === FlyerHelperMode.Always || (mode === FlyerHelperMode.Selected && selectionLevel >= SelectionLevel.Selected));
        const obj = this.flyHelper.get3DObject();
        obj.visible = isShown;
        if (isShown) {
            this.flyHelper.update(now);
            placeUpright(obj, 0, -Coords.tileHeightToWorld(this.gameObject.tileElevation), 0);
            obj.updateMatrix();
        }
    }
    private updateBehindAnim(now: number): void {
        const { behindAnim, gameObject } = this;
        if (!behindAnim) {
            return;
        }
        // The map only knows what is hidden from the usual side.
        const isShown = this.hiddenObjectsOpt.value && !isTurned() &&
            gameObject.isSpawned &&
            gameObject.tile.occluded &&
            gameObject.art.canBeHidden &&
            gameObject.zone !== ZoneType.Air;
        if (isShown) {
            behindAnim.update(now);
            if (!behindAnim.get3DObject()?.parent) {
                behindAnim.create3DObject();
                this.rootObj!.add(behindAnim.get3DObject());
                behindAnim.get3DObject().updateMatrix();
            }
        }
        else if (behindAnim.get3DObject()?.parent) {
            this.rootObj!.remove(behindAnim.get3DObject());
        }
    }
    private updateDebugLabel(): void {
        const text = this.debugTextEnabled.value ? this.gameObject.debugLabel : undefined;
        if (!text && !this.debugLabel) {
            return;
        }
        const colorHex = this.gameObject.owner.color.asHex();
        if (text === this.lastDebugLabel && colorHex === this.lastDebugLabelColorHex) {
            return;
        }
        this.lastDebugLabel = text;
        this.lastDebugLabelColorHex = colorHex;
        if (this.debugLabel) {
            this.rootObj!.remove(this.debugLabel.get3DObject());
            this.debugLabel.dispose();
            this.debugLabel = undefined;
        }
        if (text) {
            const debugLabel = new DebugLabel(text, colorHex, this.camera);
            this.debugLabel = debugLabel;
            debugLabel.create3DObject();
            debugLabel.get3DObject().renderOrder = 999999;
            this.rootObj!.add(debugLabel.get3DObject());
        }
    }
    /** One more request after the last one clears the marks away. */
    private requestMarks(now: number, isNeeded: boolean): void {
        if (isNeeded || this.hasMarks) {
            this.marks ??= PipMarks.acquire(this.rootObj!);
            this.marks?.request(this, now);
        }
    }
    paintMarks(marks: PipMarks, now: number): boolean {
        this.hasMarks = this.isDisplayed() && (this.gameObject.isBuilding() ? this.paintBuildingMarks(marks, now) : this.paintUnitMarks(marks, now));
        return this.hasMarks;
    }
    private isDisplayed(): boolean {
        for (let obj: THREE.Object3D | null | undefined = this.rootObj; obj; obj = obj.parent) {
            if (!obj.visible) {
                return false;
            }
        }
        return true;
    }
    private getSnapOffset({ hasMotion }: PipMarks, now: number): number {
        return hasMotion ? getStep(SNAP_OFFSETS, now - this.selectionTime, SNAP_TIME) : 0;
    }
    private getFrameColor({ hasMotion }: PipMarks, now: number): THREE.Color {
        return hasMotion && now - this.selectionTime < SNAP_TIME ? colors.flash : this.markColor;
    }
    private isWarning({ hasMotion }: PipMarks, now: number): boolean {
        return this.gameObject.healthTrait.level === HealthLevel.Red && (!hasMotion || Math.floor(now / WARNING_INTERVAL) % 2 === 0);
    }
    private paintUnitMarks(marks: PipMarks, now: number): boolean {
        const selectionLevel = this.lastSelectionLevel ?? SelectionLevel.None;
        const isShown = selectionLevel >= SelectionLevel.Hover;
        const { width, height } = this.sprites.getUnitBarImage(this.gameObject.isInfantry());
        const left = -width / 2;
        const top = height / 2;
        anchor.setFromMatrixPosition(this.healthMesh.matrixWorld);
        if (isShown) {
            this.paintLostHealth(marks, now, left + 1, top - 1, height - 2);
        }
        if (selectionLevel >= SelectionLevel.Selected) {
            const isInfantry = this.gameObject.isInfantry();
            const offset = this.getSnapOffset(marks, now);
            marks.addFrame(anchor, left - 1 - offset, top + offset, width + 2 + 2 * offset, UNIT_BAR_RISE + (isInfantry ? 8 : 14) + 2 * offset, isInfantry ? 6 : 9, 2, this.getFrameColor(marks, now), true);
            if (this.isOwn) {
                this.paintReload(marks, now, left, top - height, width);
            }
        }
        return this.paintPromotion(marks, now) || isShown;
    }
    private paintLostHealth(marks: PipMarks, now: number, left: number, top: number, height: number): void {
        const lost = this.maxHealthPips - this.healthPips;
        if (lost <= 0) {
            return;
        }
        const pipWidth = this.sprites.getUnitPipWidth();
        const x = left + this.healthPips * pipWidth;
        marks.addRect(anchor, x, top, lost * pipWidth, height, this.isWarning(marks, now) ? colors.warning : colors.empty, 0.75);
        const chip = this.chip.getSize(this.healthPips, now);
        if (chip > 0) {
            marks.addRect(anchor, x, top, chip * pipWidth, height, this.getLossColor(now));
        }
    }
    private getLossColor(now: number): THREE.Color {
        if (this.chip.isFlashing(now)) {
            return colors.flash;
        }
        return this.gameObject.healthTrait.level === HealthLevel.Red ? colors.lateLoss : colors.loss;
    }
    private paintReload(marks: PipMarks, now: number, left: number, top: number, width: number): void {
        const progress = this.reloadMeter.update(this.gameObject, now);
        if (progress !== undefined) {
            const inner = width - 2;
            marks.addMeter(anchor, left, top, width, RELOAD_HEIGHT, Math.max(1, Math.round(inner / RELOAD_SEGMENT)), Math.floor(progress * inner), progress < 1 ? colors.reload : colors.ready);
        }
    }
    private paintPromotion(marks: PipMarks, now: number): boolean {
        if (this.promotionTime === undefined) {
            return false;
        }
        const elapsed = now - this.promotionTime;
        if (elapsed >= PROMOTION_TIME) {
            this.promotionTime = undefined;
            return false;
        }
        const step = Math.floor(elapsed / PROMOTION_STEP);
        const isBlinkedOut = step >= PROMOTION_RISE.length - 3 && step % 2 === 1;
        if (!isBlinkedOut) {
            const width = this.gameObject.isInfantry() ? 9 : 13;
            const thickness = this.gameObject.isInfantry() ? 2 : 3;
            const top = PROMOTION_RISE[step] - UNIT_BAR_RISE / 2;
            for (let i = 0; i < (this.lastVeteranLevel ?? 1); i++) {
                marks.addChevron(anchor, -(width + 1) / 2, top - i * (thickness + 2), width, thickness, step === 0 ? colors.flash : colors.promotion);
            }
        }
        return true;
    }
    private paintBuildingMarks(marks: PipMarks, now: number): boolean {
        const selectionLevel = this.lastSelectionLevel ?? SelectionLevel.None;
        if (selectionLevel < SelectionLevel.Hover) {
            return false;
        }
        this.paintLostBuildingHealth(marks, now);
        if (selectionLevel >= SelectionLevel.Selected && this.roofHeight >= Coords.tileHeightToWorld(1)) {
            this.paintRoofCorners(marks, now);
        }
        return true;
    }
    private paintLostBuildingHealth(marks: PipMarks, now: number): void {
        const chip = this.chip.getSize(this.healthPips, now);
        if (!chip) {
            return;
        }
        const { pips } = this.sprites;
        const { x, y, width, height } = pips.getImage(PipFrame.Green);
        const color = this.getLossColor(now);
        for (let i = this.healthPips; i < this.healthPips + chip; i++) {
            anchor.setFromMatrixPosition(this.healthMesh.matrixWorld);
            anchor.x += BUILDING_PIP_SPACING;
            anchor.z += BUILDING_PIP_SPACING * (i + 0.5);
            marks.addRect(anchor, x - Math.floor(pips.width / 2), Math.floor(pips.height / 2) - y, width, height, color);
        }
    }
    /** Three arms at each corner of the roof. The rims come first, so they do not cut into the arms next to them. */
    private paintRoofCorners(marks: PipMarks, now: number): void {
        const { lines } = marks;
        const { roofHeight, gameObject: { art: { foundation } } } = this;
        const width = foundation.width * Coords.getWorldTileSize();
        const depth = foundation.height * Coords.getWorldTileSize();
        const color = this.getFrameColor(marks, now);
        const offset = this.getSnapOffset(marks, now) * Coords.ISO_WORLD_SCALE;
        for (const style of [LineStyle.Rim, LineStyle.Core]) {
            for (const [x, z] of ROOF_CORNERS) {
                const directionX = x ? 1 : -1;
                const directionZ = z ? 1 : -1;
                corner.setFromMatrixPosition(this.rootObj!.matrixWorld);
                corner.x += x * width + directionX * offset;
                corner.y += roofHeight;
                corner.z += z * depth + directionZ * offset;
                lines.addLine(corner, lineEnd.set(corner.x - (directionX * width) / 4, corner.y, corner.z), color, style);
                lines.addLine(corner, lineEnd.set(corner.x, corner.y, corner.z - (directionZ * depth) / 4), color, style);
                lines.addLine(corner, lineEnd.set(corner.x, corner.y - roofHeight / 4, corner.z), color, style);
            }
        }
    }
    dispose(): void {
        this.disposables.dispose();
        this.marks?.release(this);
        this.marks = undefined;
        this.pipsSprite?.geometry.dispose();
        this.controlGroupSprite?.geometry.dispose();
        this.primaryFactorySprite?.geometry.dispose();
        this.repairWrench?.dispose();
        this.flyHelper?.dispose();
        this.behindAnim?.dispose();
        this.debugLabel?.dispose();
    }
}
