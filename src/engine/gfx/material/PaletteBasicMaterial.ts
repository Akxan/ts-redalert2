import { Coords } from "@/game/Coords";
import { disposeWithShader } from "./disposeWithShader";
import { dugGround, dugGroundShader } from "./dugGround";
import { paletteShaderLib } from "./paletteShaderLib";
import { SNOW_LIGHT, SNOW_ON_STONES, SnowHold, snowCover, snowCoverShader } from "./snowCover";
import { shade, shadeShader } from "../lighting/shade";
import { shareSway } from "../sway/sway";
import { swayShader } from "../sway/swayShader";
import { frostShader } from "../weathering/frostShader";
import { shareWeathering } from "../weathering/weathering";
import { getWeatheredDefine, weatheringShader } from "../weathering/weatheringShader";
import { pictureWearShader } from "../weathering/wearPlaceShader";
import * as THREE from 'three';
const PaletteBasicShader = {
    uniforms: THREE.UniformsUtils.merge([
        THREE.ShaderLib.basic.uniforms,
        paletteShaderLib.uniforms,
    ]),
    vertexShader: THREE.ShaderChunk.meshbasic_vert
        .replace("#include <common>", "#include <common>\n" +
        [
            paletteShaderLib.instanceParsVertex,
            paletteShaderLib.paletteColorParsVertex,
            paletteShaderLib.vertexColorMultParsVertex,
            snowCoverShader.parsVertex,
            dugGroundShader.parsVertex,
            pictureWearShader.parsVertex,
            swayShader.parsVertex,
        ].join("\n"))
        .replace("void main() {", "void main() {\n" +
        [
            paletteShaderLib.instanceVertex,
            paletteShaderLib.paletteColorVertex,
            paletteShaderLib.vertexColorMultVertex,
            snowCoverShader.vertex,
            dugGroundShader.vertex,
            pictureWearShader.vertex,
            swayShader.vertex,
        ].join("\n")),
    fragmentShader: THREE.ShaderChunk.meshbasic_frag
        .replace("#include <common>", "#include <common>\n" +
        [
            paletteShaderLib.paletteColorParsFrag,
            paletteShaderLib.vertexColorMultParsFrag,
            snowCoverShader.parsFrag,
            dugGroundShader.parsFrag,
            pictureWearShader.parsFrag,
            frostShader.parsLeaves,
            weatheringShader.parsFrag,
            swayShader.parsFrag,
            shadeShader.parsFrag,
        ].join("\n"))
        .replace("#include <map_fragment>", swayShader.place + THREE.ShaderChunk.map_fragment.replace("vMapUv", "mapPlace"))
        .replace("#include <color_fragment>", "#include <color_fragment>\n" +
        [
            paletteShaderLib.paletteColorFrag,
            swayShader.leaves,
            snowCoverShader.frag,
            dugGroundShader.frag,
            frostShader.leaves,
            pictureWearShader.place,
            weatheringShader.aged,
            weatheringShader.cover,
            paletteShaderLib.paletteBasicLightFragment,
            paletteShaderLib.vertexColorMultFrag,
            shadeShader.frag,
        ].join("\n")),
};
export class PaletteBasicMaterial extends THREE.MeshBasicMaterial {
    uniforms: any;
    vertexShader: string;
    fragmentShader: string;
    private snowHold: SnowHold;
    get palette() {
        return this.uniforms.palette.value;
    }
    set palette(value) {
        this.uniforms.palette.value = value;
    }
    get paletteOffset() {
        return this.uniforms.paletteOffsetCount.value[0];
    }
    set paletteOffset(value) {
        this.uniforms.paletteOffsetCount.value[0] = value;
    }
    get paletteCount() {
        return this.uniforms.paletteOffsetCount.value[1];
    }
    set paletteCount(value) {
        this.uniforms.paletteOffsetCount.value[1] = value;
    }
    get extraLight() {
        return this.uniforms.extraLight.value;
    }
    set extraLight(value) {
        this.uniforms.extraLight.value = value;
    }
    /** It shows shadows. Their colour and strength follow `shade`. */
    showShade(): void {
        this.defines = { ...this.defines, SHADE: '' };
    }
    /** It shows things that lie loose on the ground: shells throw them away, see `dugGround`. */
    showCraters(): void {
        this.defines = { ...this.defines, LIES_LOOSE: '' };
    }
    set useVertexColorMult(value) {
        if (value) {
            this.defines = this.defines || {};
            this.defines.USE_VERTEX_COLOR_MULT = "";
        }
        else if (this.defines) {
            delete this.defines.USE_VERTEX_COLOR_MULT;
        }
    }
    /**
     * @param snowHold For pictures from a `TextureAtlas` that stand in the open
     * @param sways The geometry has the attributes of `swayShader`
     */
    constructor({ palette, paletteCount, paletteOffset, extraLight, useVertexColorMult, flatShading, useRedIndex, snowHold = SnowHold.None, sways = false, ...options }: any = {}) {
        if (options.side === undefined) {
            options.side = THREE.DoubleSide;
        }
        super(options);
        // Sprites are flat: drawing back and front one after the other gives the same picture for twice the price.
        this.forceSinglePass = true;
        this.uniforms = THREE.UniformsUtils.clone(PaletteBasicShader.uniforms);
        if (palette) {
            this.palette = palette;
        }
        if (paletteCount) {
            this.paletteCount = paletteCount;
        }
        if (paletteOffset) {
            this.paletteOffset = paletteOffset;
        }
        if (extraLight) {
            this.extraLight.copy(extraLight);
        }
        if (useVertexColorMult) {
            this.useVertexColorMult = useVertexColorMult;
        }
        this.vertexShader = PaletteBasicShader.vertexShader;
        this.fragmentShader = PaletteBasicShader.fragmentShader;
        // A `TextureAtlas` has the index in its first channel.
        if (useRedIndex || options.map?.format === THREE.RGFormat) {
            this.defines = this.defines || {};
            this.defines.USE_RED_INDEX = '';
        }
        this.snowHold = snowHold;
        if (snowHold !== SnowHold.None) {
            this.defines = this.defines || {};
            this.setWeathering(getWeatheredDefine());
            this.defines.SNOW_LIGHT = snowHold === SnowHold.Leaves ? SNOW_LIGHT.leaves : snowHold === SnowHold.Stones ? SNOW_LIGHT.stones : SNOW_LIGHT.roofs;
            this.defines.SNOW_SHARE = (snowHold === SnowHold.Stones ? SNOW_ON_STONES : 1).toFixed(2);
            this.defines.SNOW_PIXELS = (1 / Coords.ISO_WORLD_SCALE).toFixed(6);
        }
        if (sways) {
            this.defines = this.defines || {};
            this.defines.SWAYS = '';
        }
        this.type = "PaletteBasicMaterial";
        this.onBeforeCompile = (shader: any) => {
            shader.uniforms = THREE.UniformsUtils.merge([shader.uniforms, this.uniforms]);
            shader.uniforms.snowCover = snowCover;
            shareWeathering(shader.uniforms);
            shareSway(shader.uniforms);
            shader.uniforms.shade = shade;
            Object.assign(shader.uniforms, dugGround);
            shader.vertexShader = this.vertexShader;
            shader.fragmentShader = this.fragmentShader;
        };
        this.needsUpdate = true;
    }
    onBeforeRender(): void {
        const level = getWeatheredDefine();
        if (this.snowHold !== SnowHold.None && this.defines.WEATHERED !== level) {
            this.setWeathering(level);
            this.needsUpdate = true;
        }
    }
    /** Without weathering everything gets the snow of the trees. */
    private setWeathering(level: ReturnType<typeof getWeatheredDefine>): void {
        this.defines.WEATHERED = level;
        this.defines.CATCHES_SNOW = level && this.snowHold !== SnowHold.Leaves && this.snowHold !== SnowHold.Stones ? false : '';
    }
    copy(source) {
        super.copy(source);
        this.snowHold = source.snowHold;
        this.defines = { ...source.defines };
        this.fragmentShader = source.fragmentShader;
        this.vertexShader = source.vertexShader;
        this.uniforms = THREE.UniformsUtils.clone(source.uniforms);
        this.palette = source.palette;
        return this;
    }
    dispose(): void {
        disposeWithShader(this, super.dispose);
    }
}
