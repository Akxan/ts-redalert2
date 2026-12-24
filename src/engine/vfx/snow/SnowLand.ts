import { Vector2, Vector4, type Texture } from "three";
import { aimSnakes } from "../terrain/paint/landSnakes";
import type { SnowField } from "./SnowField";
/**
 * What the shaders of the 3D view know of the snow that moving air and heat have moved about. `SnowModule` fills it,
 * `MOVED_SNOW` is the other side of it.
 */
export class SnowLand {
    readonly uniforms = {
        /** See `SnowField`. */
        uSnowField: { value: null as Texture | null },
        /** Whether anything is on that picture (0 or 1), and how loose the snow of the land is: 0 = wet, frozen hard, or there is none. */
        uSnowMoved: { value: new Vector2(0, 0) },
        /** Where the streamers of drift snow run, see `aimSnakes`. */
        uSnakeWays: { value: new Vector4(25, 0, 24, 7) },
    };
    private picture?: SnowField;
    get field(): SnowField | undefined {
        return this.picture;
    }
    set field(field: SnowField | undefined) {
        this.picture = field;
        this.uniforms.uSnowField.value = field?.texture ?? null;
        this.uniforms.uSnowMoved.value.set(0, 0);
    }
    /** 0..1, how loose the snow is that lies there: 1 = the wind takes it along. */
    get powder(): number {
        return this.picture ? this.uniforms.uSnowMoved.value.y : 0;
    }
    show(isUsed: boolean, powder: number, wind: { readonly x: number; readonly z: number }): void {
        this.uniforms.uSnowMoved.value.set(isUsed ? 1 : 0, powder);
        aimSnakes(this.uniforms.uSnakeWays.value, wind.x, wind.z);
    }
}
/** One battlefield at a time, so one cover of snow. */
export const snowLand = new SnowLand();
