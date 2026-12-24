import * as THREE from 'three';
import { buildMasterPalette, RAMP_START, TEAM_START, TEAM_TONES, type RampName } from '../model/MasterPalette';
import { MaterialKind } from '../model/ModelPack';
import { SURFACE_NUMBER, type SurfaceName } from './surfacePicture';
import { createSurfaceTexture } from './SurfaceTexture';
const KIND_OF_RAMP: Partial<Record<RampName, number>> = {
    steel: MaterialKind.Metal, gun: MaterialKind.Metal, copper: MaterialKind.Copper,
    cream: MaterialKind.Metal, white: MaterialKind.Metal, olive: MaterialKind.Metal, red: MaterialKind.Metal,
    orange: MaterialKind.Metal, gold: MaterialKind.Metal,
    stone: MaterialKind.Masonry, sand: MaterialKind.Masonry, brick: MaterialKind.Masonry, terracotta: MaterialKind.Masonry,
    asphalt: MaterialKind.Masonry,
    wood: MaterialKind.Wood, timber: MaterialKind.Wood,
};
const RAMP_TONES = 8;
/** Kind of material that each colour of the master palette stands for. */
export const MATERIAL_KINDS = createKinds();
/** Surface of what does not say what it is made of, by colour: if it is metal, if it is masonry, and if it is neither. */
const SURFACE_OF_RAMP: Partial<Record<RampName | 'team', readonly [SurfaceName, SurfaceName, SurfaceName]>> = {
    ...Object.fromEntries((['steel', 'gun', 'copper', 'teal'] as const).map((ramp) => [ramp, ['plate', 'rough', 'none']])),
    ...Object.fromEntries((['cream', 'white', 'olive', 'red', 'orange', 'gold', 'violet', 'team'] as const).map((ramp) => [ramp, ['plate', 'plaster', 'cloth']])),
    ...Object.fromEntries((['stone', 'sand', 'brick', 'terracotta'] as const).map((ramp) => [ramp, ['plate', 'rough', 'cloth']])),
    asphalt: ['plate', 'felt', 'cloth'], wood: ['plate', 'rough', 'grain'], timber: ['plate', 'rough', 'grain'],
    glass: ['glass', 'glass', 'glass'], cloth: ['plate', 'plaster', 'cloth'], skin: ['plate', 'plaster', 'skin'],
};
/** Rows before the colours of the players: colours, properties, kind of material. */
const FIRST_TEAM_ROW = 3;
const MAX_TEAMS = 61;
/**
 * The master palette as a texture, 256 texels wide. Row 0 holds the colours, row 1 own light, gloss, material (kind in the
 * lower three bits, surface above them) and hold for snow, row 2 the surface it has as metal (g), as masonry (b) and as anything
 * else (a), and from row 3 on every player has their own tones.
 */
export class PaletteTexture {
    readonly texture: THREE.DataTexture;
    /** What surfaces look like from close by. */
    readonly surfaces: THREE.IUniform<THREE.DataArrayTexture> = { value: createSurfaceTexture() };
    private readonly data: Uint8Array;
    private readonly teams = new Map<number, number>();
    constructor() {
        const rows = FIRST_TEAM_ROW + MAX_TEAMS;
        this.data = new Uint8Array(256 * 4 * rows);
        this.data.set(buildMasterPalette());
        for (const [ramp, surfaces] of Object.entries(SURFACE_OF_RAMP)) {
            const first = ramp === 'team' ? TEAM_START : RAMP_START[ramp as RampName], tones = ramp === 'team' ? TEAM_TONES : RAMP_TONES;
            for (let i = first; i < first + tones; i++) {
                surfaces.forEach((name, k) => this.data[(2 * 256 + i) * 4 + 1 + k] = SURFACE_NUMBER[name]);
            }
        }
        MATERIAL_KINDS.forEach((kind, i) => {
            const [asMetal, asMasonry, asOther] = this.data.subarray((2 * 256 + i) * 4 + 1);
            const surface = kind === MaterialKind.Metal || kind === MaterialKind.Copper ? asMetal : kind === MaterialKind.Masonry ? asMasonry : asOther;
            this.data[(256 + i) * 4 + 2] = kind | surface << 3;
        });
        this.texture = new THREE.DataTexture(this.data, 256, rows, THREE.RGBAFormat, THREE.UnsignedByteType);
        this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter;
        this.texture.needsUpdate = true;
        this.team(0xdc2a1e);
    }
    /** Row of a player's colour. Made on first use; beyond 61 colours the first one has to do. */
    team(color: number): number {
        let row = this.teams.get(color);
        if (row === undefined) {
            if (this.teams.size >= MAX_TEAMS) {
                return FIRST_TEAM_ROW;
            }
            row = FIRST_TEAM_ROW + this.teams.size;
            this.teams.set(color, row);
            const tones = teamTones(color);
            for (let i = 0; i < TEAM_TONES; i++) {
                this.data.set([...tones[i], 255], (row * 256 + TEAM_START + i) * 4);
            }
            this.texture.needsUpdate = true;
        }
        return row;
    }
    dispose(): void {
        this.texture.dispose();
        this.surfaces.value.dispose();
    }
}
function createKinds(): Uint8Array {
    const kinds = Uint8Array.from({ length: 256 }, (_, i) => i >= TEAM_START && i < TEAM_START + TEAM_TONES ? MaterialKind.Metal : MaterialKind.None);
    for (const [ramp, kind] of Object.entries(KIND_OF_RAMP)) {
        kinds.fill(kind, RAMP_START[ramp as RampName], RAMP_START[ramp as RampName] + RAMP_TONES);
    }
    return kinds;
}
type Triple = [number, number, number];
/** Sixteen tones of a player's colour, brightest first: lights lean to yellow, shades to blue-violet. */
export function teamTones(color: number): Triple[] {
    const [lightness, a, b] = toLab(color), chroma = Math.hypot(a, b);
    const light: Triple = [clamp(lightness + 0.24, 0.78, 0.95), a * 0.62 + 0.004, b * 0.62 + 0.055 * (0.4 + chroma * 2)];
    const dark: Triple = [0.215 + lightness * 0.06, a * 0.36 + 0.022, b * 0.2 - 0.045];
    const turn = 0.36;
    return Array.from({ length: TEAM_TONES }, (_, i) => {
        const t = i / (TEAM_TONES - 1), own: Triple = [lightness, a, b];
        const [from, to, step] = t < turn ? [light, own, t / turn] : [own, dark, Math.pow((t - turn) / (1 - turn), 0.92)];
        return fromLab(from.map((v, k) => v + (to[k] - v) * step) as Triple);
    });
}
function toLab(color: number): Triple {
    const [r, g, b] = [color >> 16 & 255, color >> 8 & 255, color & 255].map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromLab([lightness, a, b]: Triple): Triple {
    const l = Math.pow(lightness + 0.3963377774 * a + 0.2158037573 * b, 3);
    const m = Math.pow(lightness - 0.1055613458 * a - 0.0638541728 * b, 3);
    const s = Math.pow(lightness - 0.0894841775 * a - 1.291485548 * b, 3);
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => {
        const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
        return Math.round(clamp(c, 0, 1) * 255);
    }) as Triple;
}
function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}
