import { WithPosition } from "@/engine/renderable/WithPosition";
import { ShpRenderable } from "@/engine/renderable/ShpRenderable";
import { Projectile as GameProjectile, ProjectileState } from "@/game/gameobject/Projectile";
import { WeaponType } from "@/game/WeaponType";
import { BlobShadow } from "@/engine/renderable/entity/unit/BlobShadow";
import { NukeLightingFx } from "@/engine/gfx/lighting/NukeLightingFx";
import { ObjectRules } from "@/game/rules/ObjectRules";
import { classifyWeapon, WeaponClass } from "@/engine/vfx/combat/weaponClass";
import { toDrawn, toDrawnGround, toDrawnMuzzle } from "@/engine/vfx/core/drawnPlace";
import { createTravelFx, createWeaponFx, type TravelFx } from "@/engine/vfx/energy/projectileFx";
import { quaternionFromVec3 } from "@/game/math/geometry";
import { PaletteType } from "@/engine/type/PaletteType";
import { faceViewer, turnDirection } from "@/engine/gfx/facing";
import * as THREE from "three";
import { createOwnerPalettes } from "./ownerPalettes";
/** World units until a shot from the drawn muzzle is on its path in the match, and before the target where it leaves this path again. */
const MERGE_WAY = 400;
export class Projectile {
    public gameObject: any;
    public rules: any;
    public imageFinder: any;
    public voxels: any;
    public voxelAnims: any;
    public theater: any;
    public palette: any;
    public specialPalette: any;
    public camera: any;
    public gameSpeed: any;
    public lighting: any;
    public lightingDirector: any;
    public vxlBuilderFactory: any;
    public useSpriteBatching: boolean;
    public useMeshInstancing: boolean;
    public plugins: any[] = [];
    public objectArt: any;
    public label: string;
    public withPosition: WithPosition;
    public extraLight: THREE.Vector3;
    public paletteRemaps: any[];
    public target?: THREE.Object3D;
    public blobShadow?: BlobShadow;
    public vxlRotWrapper?: THREE.Object3D;
    public lastDirection?: number;
    public shpRenderable?: ShpRenderable;
    public lastState?: any;
    public renderableManager?: any;
    public vxlBuilder?: any;
    private travelFx?: TravelFx;
    /** Where the match has fired it, and the way from there to the muzzle on the screen. */
    private readonly start = new THREE.Vector3();
    private readonly aside = new THREE.Vector3();
    /** It has left the barrel of a model, so the offset within the picture of the shooter means nothing. */
    private hasModelMuzzle = false;
    /** The way from the goal in the match to the one on the screen. */
    private readonly beside = new THREE.Vector3();
    private readonly place = new THREE.Vector3();
    constructor(gameObject: any, rules: any, imageFinder: any, voxels: any, voxelAnims: any, theater: any, palette: any, specialPalette: any, camera: any, gameSpeed: any, lighting: any, lightingDirector: any, vxlBuilderFactory: any, useSpriteBatching: boolean, useMeshInstancing: boolean) {
        this.gameObject = gameObject;
        this.rules = rules;
        this.imageFinder = imageFinder;
        this.voxels = voxels;
        this.voxelAnims = voxelAnims;
        this.theater = theater;
        this.palette = palette;
        this.specialPalette = specialPalette;
        this.camera = camera;
        this.gameSpeed = gameSpeed;
        this.lighting = lighting;
        this.lightingDirector = lightingDirector;
        this.vxlBuilderFactory = vxlBuilderFactory;
        this.useSpriteBatching = useSpriteBatching;
        this.useMeshInstancing = useMeshInstancing;
        this.plugins = [];
        this.objectArt = gameObject.art;
        this.label = "projectile_" + gameObject.rules.name;
        this.withPosition = new WithPosition();
        this.extraLight = new THREE.Vector3();
        this.updateLighting();
        if (this.gameObject.rules.firersPalette) {
            const paletteType = this.gameObject.fromObject?.art.paletteType ?? PaletteType.Unit;
            const customPaletteName = this.gameObject.fromObject?.art.customPaletteName;
            this.palette = this.theater.getPalette(paletteType, customPaletteName);
            if (this.gameObject.art.remapable) {
                this.palette = this.palette.clone();
                this.palette.remap(this.gameObject.fromPlayer.color);
            }
        }
        if (this.gameObject.rules.firersPalette && this.objectArt.remapable) {
            this.paletteRemaps = createOwnerPalettes(this.rules.colors, this.palette, this.gameObject.fromPlayer?.color);
        }
        else {
            this.paletteRemaps = [this.palette];
        }
    }
    registerPlugin(plugin: any): void {
        this.plugins.push(plugin);
    }
    updateLighting(): void {
        this.plugins.forEach((plugin) => plugin.updateLighting?.());
        if (this.objectArt.isVoxel) {
            this.extraLight.setScalar(Math.PI * 1.5 + this.lighting.computeNoAmbient(this.objectArt.lightingType, this.gameObject.tile, this.gameObject.tileElevation));
        }
        else {
            this.extraLight
                .copy(this.lighting.compute(this.objectArt.lightingType, this.gameObject.tile, this.gameObject.tileElevation))
                .addScalar(-1);
        }
    }
    getIntersectTarget(): any { }
    get3DObject(): THREE.Object3D | undefined {
        return this.target;
    }
    create3DObject(): void {
        let obj = this.get3DObject();
        if (!obj) {
            obj = new THREE.Object3D();
            obj.name = this.label;
            this.target = obj;
            obj.matrixAutoUpdate = false;
            this.withPosition.matrixUpdate = true;
            this.withPosition.applyTo(this);
            this.createObjects(obj);
        }
    }
    setPosition(position: {
        x: number;
        y: number;
        z: number;
    }): void {
        const place = this.place.copy(position);
        place.addScaledVector(this.aside, Math.max(0, 1 - this.start.distanceTo(position) / MERGE_WAY));
        this.approachGoal(position);
        this.withPosition.setPosition(place.x, place.y, place.z);
    }
    getPosition(): THREE.Vector3 {
        return this.withPosition.getPosition();
    }
    update(time: number, deltaTime: number): void {
        this.plugins.forEach((plugin) => plugin.update(time));
        if (deltaTime > 0 && !this.gameObject.isDestroyed && this.gameObject.state !== ProjectileState.Impact) {
            const velocity = this.gameObject.velocity.clone();
            const movement = velocity.multiplyScalar(deltaTime);
            const newPosition = movement.add(this.gameObject.position.worldPosition);
            this.setPosition(newPosition);
        }
        this.blobShadow?.update(time, deltaTime);
        const picture = this.shpRenderable?.get3DObject();
        if (picture) {
            faceViewer(picture);
        }
        const direction = this.vxlRotWrapper ? this.gameObject.direction : turnDirection(this.gameObject.direction);
        if (!this.vxlRotWrapper &&
            this.lastDirection !== undefined &&
            this.lastDirection === direction) {
        }
        else {
            if (this.shpRenderable && this.shpRenderable.frameCount > 2) {
                this.lastDirection = direction;
                this.updateShapeFrame(direction);
            }
            else if (this.vxlRotWrapper) {
                const quaternion = quaternionFromVec3(this.gameObject.velocity.clone().negate());
                this.vxlRotWrapper.rotation.setFromQuaternion(quaternion, "YXZ");
                if (this.gameObject.rules.vertical) {
                    this.vxlRotWrapper.rotation.y = THREE.MathUtils.degToRad(180 + direction);
                }
                this.vxlRotWrapper.updateMatrix();
            }
        }
        if (this.gameObject.state !== this.lastState) {
            this.lastState = this.gameObject.state;
            if (this.gameObject.state === ProjectileState.Impact) {
                this.target!.visible = false;
                this.renderableManager.createTransientAnim(this.gameObject.impactAnim, (anim: any) => {
                    anim.setPosition(this.gameObject.position.worldPosition);
                });
                if (this.gameObject.isNuke) {
                    this.lightingDirector.addEffect(new NukeLightingFx());
                }
            }
        }
    }
    updateShapeFrame(direction: number): void {
        let frame = 0;
        if (this.objectArt.rotates) {
            frame = Math.round((((direction - 45 + 360) % 360) / 360) * 32) % 32;
        }
        this.shpRenderable!.setFrame(frame);
    }
    createObjects(parent: THREE.Object3D): void {
        if (this.gameObject.fromWeapon.rules.isSonic) {
            return;
        }
        if (!this.gameObject.rules.inviso &&
            this.gameObject.rules.imageName !== ObjectRules.IMAGE_NONE) {
            if (this.gameObject.art.isVoxel) {
                const imageName = this.objectArt.imageName.toLowerCase();
                const vxlFile = imageName + ".vxl";
                const vxlData = this.voxels.get(vxlFile);
                if (!vxlData) {
                    throw new Error(`VXL missing for projectile ${this.gameObject.rules.name}. Vxl file ${vxlFile} not found.`);
                }
                const hvaData = this.objectArt.noHva
                    ? undefined
                    : this.voxelAnims.get(imageName + ".hva");
                const builder = this.vxlBuilder = this.vxlBuilderFactory.create(vxlData, hvaData, this.paletteRemaps, this.palette);
                builder.setExtraLight(this.extraLight);
                const vxlObject = builder.build();
                const rotWrapper = this.vxlRotWrapper = new THREE.Object3D();
                rotWrapper.rotation.order = "YXZ";
                rotWrapper.matrixAutoUpdate = false;
                rotWrapper.add(vxlObject);
                parent.add(rotWrapper);
            }
            else {
                const imageData = this.imageFinder.findByObjectArt(this.objectArt);
                const drawOffset = this.objectArt.getDrawOffset();
                const isArcing = this.gameObject.rules.arcing;
                const hasShadow = this.gameObject.rules.shadow && !isArcing && imageData.numImages > 1;
                const renderable = ShpRenderable.factory(imageData, this.palette, this.camera, drawOffset, hasShadow);
                renderable.setBatched(this.useSpriteBatching);
                if (this.useSpriteBatching) {
                    renderable.setBatchPalettes(this.paletteRemaps);
                }
                renderable.setExtraLight(this.extraLight);
                renderable.create3DObject();
                this.shpRenderable = renderable;
                parent.add(renderable.get3DObject());
                if (isArcing) {
                    this.blobShadow = new BlobShadow(this.gameObject, 1.5, this.useMeshInstancing);
                    this.blobShadow.create3DObject();
                    parent.add(this.blobShadow.get3DObject());
                }
            }
            if (this.gameObject.fromWeapon.type === WeaponType.DeathWeapon) {
                parent.visible = false;
            }
        }
    }
    /**
     * Whoever fires may have sunk into a crater or lean: on the screen the shot leaves his muzzle there. Splinters belong to nobody
     * and start where the shot before them has hit.
     */
    private leaveMuzzle(): void {
        const { fromObject, fromWeapon, position: { worldPosition } } = this.gameObject;
        const { start, aside } = this;
        start.copy(worldPosition);
        aside.copy(worldPosition);
        if (fromObject) {
            this.hasModelMuzzle = toDrawnMuzzle(this, fromObject, aside, classifyWeapon(fromWeapon, fromObject) === WeaponClass.Rocket);
        }
        else {
            toDrawnGround(this, aside);
        }
        aside.sub(start);
        this.setPosition(start);
    }
    /**
     * The same at the end: it comes in where the unit is on the screen, also if somebody else has destroyed it in the meantime,
     * or where the ground is. Whatever else it may be fired at is drawn where the match has it.
     */
    private approachGoal(position: THREE.Vector3Like): void {
        const { beside, gameObject: { target, aimPoint } } = this;
        const { obj } = target;
        if (obj && !obj.isUnit()) {
            return;
        }
        const goal = obj?.position.worldPosition ?? aimPoint ?? target.getWorldCoords();
        const way = Math.min(MERGE_WAY, this.start.distanceTo(goal));
        const left = goal.distanceTo(position);
        if (left < way) {
            if (!obj) {
                toDrawnGround(this, beside.copy(goal));
                beside.sub(goal);
            }
            else if (obj.isSpawned) {
                toDrawn(this, obj, beside.copy(goal));
                beside.sub(goal);
            }
            this.place.addScaledVector(beside, 1 - left / way);
        }
    }
    onCreate(renderableManager: any): void {
        this.renderableManager = renderableManager;
        this.leaveMuzzle();
        this.plugins.forEach((plugin) => plugin.onCreate(renderableManager));
        const isPrismSecondary = this.gameObject.fromObject?.name === this.rules.general.prism.type &&
            this.gameObject.fromWeapon.type === WeaponType.Secondary;
        let fireOffset: number[];
        if (this.gameObject.fromObject) {
            if (this.gameObject.fromWeapon.type === WeaponType.Primary ||
                this.gameObject.fromWeapon.type === WeaponType.DeathWeapon ||
                isPrismSecondary) {
                fireOffset = this.gameObject.fromObject.art.primaryFirePixelOffset;
            }
            else {
                fireOffset = this.gameObject.fromObject.art.secondaryFirePixelOffset;
            }
        }
        else {
            fireOffset = [];
        }
        const weaponRules = this.gameObject.fromWeapon.rules;
        if (this.gameObject.fromWeapon.type !== WeaponType.DeathWeapon &&
            !weaponRules.limboLaunch) {
            const animList = this.gameObject.fromWeapon.rules.anim;
            let animName: string | undefined;
            if (animList.length) {
                if (animList.length === 1) {
                    animName = animList[0];
                }
                else {
                    const direction = this.gameObject.direction;
                    const index = Math.round((((45 - direction + 360) % 360) / 360) * 8) % 8;
                    animName = animList[index];
                }
            }
            else if (this.gameObject.fromWeapon.warhead.rules.nukeMaker) {
                animName = this.rules.audioVisual.nukeTakeOff;
            }
            if (animName) {
                renderableManager.createTransientAnim(animName, (anim: any) => {
                    anim.setPosition(this.getPosition());
                    if (fireOffset.length && !this.hasModelMuzzle) {
                        anim.extraOffset = { x: fireOffset[0], y: -fireOffset[1] / 2 };
                    }
                });
            }
        }
        const weaponFx = createWeaponFx(this.gameObject, this.rules, this.specialPalette, this.gameSpeed.value, this);
        if (weaponFx) {
            renderableManager.addEffect(weaponFx);
        }
        this.travelFx = createTravelFx(this.gameObject, () => this.target, this.gameSpeed.value);
        if (this.travelFx) {
            renderableManager.addEffect(this.travelFx);
        }
    }
    onRemove(renderableManager: any): void {
        this.renderableManager = undefined;
        this.plugins.forEach((plugin) => plugin.onRemove(renderableManager));
        this.travelFx?.finish();
    }
    dispose(): void {
        this.plugins.forEach((plugin) => plugin.dispose());
        this.shpRenderable?.dispose();
        this.vxlBuilder?.dispose();
        this.blobShadow?.dispose();
    }
}
