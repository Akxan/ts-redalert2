import { Vector2, Vector4, type Texture } from "three";
/**
 * What the weather has laid on the ground, for the land of the 3D view: it is a part of the ground there. In the classic
 * view layers of quads lie on the pictures of the map instead.
 */
export class LandCovers {
    readonly uniforms = {
        /** Hailstones, ice of freezing rain, drought, snow that the wind has piled up: 0 to 1. */
        uCovers: { value: new Vector4() },
        /** Direction in which the wind piles up the snow (x, z). */
        uDriftWay: { value: new Vector2(Math.SQRT1_2, Math.SQRT1_2) },
        /** Broken ice, strength of what a tornado has swept, the way it took (0.5 = none), and on its other half the moved snow. See `LandSheet`. */
        uSheet: { value: null as Texture | null },
        /** Whether there is anything of the first, and the size of the map in tiles. */
        uTrailed: { value: 0 },
        uSheetTiles: { value: new Vector2(1, 1) },
        /** Sun that comes through the clouds while the ground may be wet, 0 to 1. */
        uSunny: { value: 0 },
    };
    set hail(amount: number) {
        this.uniforms.uCovers.value.x = amount;
    }
    set ice(amount: number) {
        this.uniforms.uCovers.value.y = amount;
    }
    set parched(amount: number) {
        this.uniforms.uCovers.value.z = amount;
    }
    set drifts(amount: number) {
        this.uniforms.uCovers.value.w = amount;
    }
    set sunlight(amount: number) {
        this.uniforms.uSunny.value = amount;
    }
    /** @param angle Radians, where the wind blows */
    turn(angle: number): void {
        this.uniforms.uDriftWay.value.set(Math.cos(angle), Math.sin(angle));
    }
    /** @param width Of the map, in tiles */
    setTrails(texture: Texture, width: number, height: number): void {
        this.uniforms.uSheet.value = texture;
        this.uniforms.uSheetTiles.value.set(width, height);
    }
    set isTrailed(isTrailed: boolean) {
        this.uniforms.uTrailed.value = isTrailed ? 1 : 0;
    }
    clear(): void {
        this.uniforms.uCovers.value.set(0, 0, 0, 0);
        this.isTrailed = false;
        this.sunlight = 0;
    }
}
export const landCovers = new LandCovers();
