import { TrailerSmokeFx } from "@/engine/renderable/fx/TrailerSmokeFx";
import * as THREE from "three";
export class TrailerSmokePlugin {
    private gameObject: any;
    private art: any;
    private theater: any;
    private imageFinder: any;
    private gameSpeed: any;
    private initialPosition: THREE.Vector3;
    private renderableManager?: any;
    private trailerFx?: TrailerSmokeFx;
    constructor(gameObject: any, art: any, theater: any, imageFinder: any, gameSpeed: any) {
        this.gameObject = gameObject;
        this.art = art;
        this.theater = theater;
        this.imageFinder = imageFinder;
        this.gameSpeed = gameSpeed;
    }
    onCreate(renderableManager: any): void {
        this.initialPosition = this.gameObject.position.worldPosition.clone();
        this.renderableManager = renderableManager;
    }
    update(time: number): void {
        if (this.renderableManager &&
            !this.trailerFx &&
            !this.gameObject.position.worldPosition.equals(this.initialPosition)) {
            const trail = this.findTrail();
            const anim = trail && this.art.getAnimation(trail.name);
            const images = anim && this.imageFinder.tryFind(anim.imageName, anim.useTheaterExtension);
            if (images) {
                const palette = this.theater.getPalette(anim.paletteType);
                this.trailerFx = new TrailerSmokeFx(this.gameObject.position.worldPosition, trail.spawnDelay, anim, images, palette, this.gameSpeed);
                this.renderableManager.addEffect(this.trailerFx);
            }
        }
    }
    private findTrail(): {
        name: string;
        spawnDelay: number;
    } | undefined {
        const { gameObject } = this;
        const { art, rules } = gameObject;
        if (gameObject.isAircraft()) {
            const name = rules.missileSpawn ? "V3TRAIL" : gameObject.isCrashing ? "SGRYSMK1" : undefined;
            return name ? { name, spawnDelay: art.spawnDelay } : undefined;
        }
        if (gameObject.isProjectile()) {
            return art.trailer ? { name: art.trailer, spawnDelay: art.spawnDelay } : undefined;
        }
        return gameObject.isDebris() && rules.trailerAnim ? { name: rules.trailerAnim, spawnDelay: rules.trailerSeparation } : undefined;
    }
    onRemove(): void {
        this.renderableManager = undefined;
        this.trailerFx?.finishAndRemove();
    }
    dispose(): void {
        this.trailerFx?.finishAndRemove();
    }
}
