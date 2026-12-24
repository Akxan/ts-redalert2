import * as THREE from 'three';
import { MASTER_COLORS, RAMP_START } from '@/engine/view3d/model/MasterPalette';
import { createSolidMesh, SolidMaterial } from '@/engine/view3d/material/SolidMaterial';
import type { SolidStage } from '@/engine/view3d/things/StoneField';
import { LAND_TONES } from '../../terrain/paint/landTones';
import type { RockShot } from '../../core/VfxSignals';
import { RockSort } from '../fall/breakBoulder';
/** Scars on the whole map. The oldest one gives way to a new one. */
const MOST = 320;
/** Half the side of the square that holds a scar, in world units, and how far it lies above the rock. */
const HALF = [3.6, 7.4] as const, ABOVE = 0.9;
/** Colours of broken rock, for each `RockSort`: the scar, and its middle. */
const FRESH = [LAND_TONES.ROCK, MASTER_COLORS.slice(RAMP_START.sand, RAMP_START.sand + 8), MASTER_COLORS.slice(RAMP_START.terracotta, RAMP_START.terracotta + 8), LAND_TONES.ROCK];
const colors = (tone: number) => FRESH.map((ramp) => ramp[tone]).map((color) => `vec3(${[color >> 16, (color >> 8) & 255, color & 255].map((part) => (part / 255).toFixed(3)).join(', ')})`).join(', ');
const VERTEX = `
in vec3 aPlace;
in vec3 aOut;
/** Place in the square, -1..1, the kind of rock, a random number. */
in vec4 aScar;
out vec3 vOut;
out vec4 vScar;
void main() {
    vOut = aOut;
    vScar = aScar;
    gl_Position = projectionMatrix * viewMatrix * vec4(aPlace, 1.0);
}`;
const FRAGMENT = `
in vec3 vOut;
in vec4 vScar;
/** Snow, wetness, rain, snowfall. */
uniform vec4 uClimate;
const vec3 PALE[4] = vec3[4](${colors(6)});
const vec3 DEEP[4] = vec3[4](${colors(3)});
void main() {
    // Knocked out along the grain of the rock: longer than wide, with a ragged edge.
    float luck = vScar.w * 40.0;
    vec2 place = vScar.xy * vec2(1.0, 1.25 + 0.5 * sin(luck * 3.7));
    float angle = atan(place.y, place.x), rim = 0.8 + 0.09 * sin(angle * 2.0 + luck) + 0.07 * sin(angle * 5.0 + luck * 2.3) + 0.04 * sin(angle * 11.0 + luck * 5.1), far = length(place) / rim;
    if (far > 1.0) {
        discard;
    }
#ifndef SHADOW
    int sort = int(vScar.z + 0.5);
    float deep = 1.0 - smoothstep(0.2, 0.55, far);
    vec3 color = mix(PALE[sort] * (0.86 + 0.14 * fract(luck)), DEEP[sort], 0.75 * deep) * (1.0 - 0.25 * uClimate.y);
    writeSurface(color, normalize(vOut + 0.35 * vec3(vScar.x, 0.0, vScar.y) * far), 0.0, 0.0, 0);
#endif
}`;
interface Scar {
    readonly shot: RockShot;
    readonly half: number;
    readonly turn: number;
    readonly luck: number;
    readonly sort: RockSort;
}
/** The pale spots where bullets have chipped rock. They stay until the rock breaks. */
export class RockScars {
    private readonly scars: (Scar | undefined)[] = [];
    private readonly places = new Float32Array(MOST * 12);
    private readonly outs = new Float32Array(MOST * 12);
    private readonly marks = new Float32Array(MOST * 16);
    private readonly geometry = new THREE.BufferGeometry();
    private readonly material: SolidMaterial;
    private readonly mesh: THREE.Mesh;
    private next = 0;
    constructor(stage: SolidStage) {
        const { geometry } = this, indices = new Uint16Array(MOST * 6);
        for (let i = 0; i < MOST; i++) {
            indices.set([0, 1, 2, 0, 2, 3].map((corner) => corner + i * 4), i * 6);
        }
        geometry.setAttribute('aPlace', new THREE.BufferAttribute(this.places, 3));
        geometry.setAttribute('aOut', new THREE.BufferAttribute(this.outs, 3));
        geometry.setAttribute('aScar', new THREE.BufferAttribute(this.marks, 4));
        geometry.setIndex(new THREE.BufferAttribute(indices, 1));
        geometry.setDrawRange(0, 0);
        this.material = new SolidMaterial({ vertex: VERTEX, fragment: FRAGMENT, uniforms: { uClimate: stage.uniforms.uClimate } });
        stage.finish?.(this.material);
        this.mesh = createSolidMesh(geometry, this.material, false);
        stage.group.add(this.mesh);
    }
    get count(): number {
        return this.scars.reduce((sum, scar) => sum + +!!scar, 0);
    }
    /** @param size 0..1, @param turn and @param luck Any random numbers from 0 to 1 */
    add(shot: RockShot, sort: RockSort, size: number, turn: number, luck: number): void {
        const number = this.next++ % MOST;
        this.scars[number] = { shot, sort, half: HALF[0] + (HALF[1] - HALF[0]) * size, turn: turn * Math.PI * 2, luck };
        this.lay(number);
        this.show();
    }
    /** The rock of these cells is not what it was. */
    remove(isGone: (rx: number, ry: number) => boolean): void {
        let hasGone = false;
        this.scars.forEach((scar, number) => {
            if (scar && isGone(scar.shot.rx, scar.shot.ry)) {
                this.hide(number);
                hasGone = true;
            }
        });
        hasGone && this.show();
    }
    /** Boulders on some cells move apart, and what is on them goes along. */
    follow(isMoving: (rx: number, ry: number) => boolean): void {
        let hasMoved = false;
        this.scars.forEach((scar, number) => {
            if (scar?.shot.locate && isMoving(scar.shot.rx, scar.shot.ry)) {
                this.lay(number);
                hasMoved = true;
            }
        });
        hasMoved && this.show();
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.geometry.dispose();
        this.material.dispose();
    }
    private hide(number: number): void {
        this.scars[number] = undefined;
        this.places.fill(0, number * 12, number * 12 + 12);
    }
    private lay(number: number): void {
        const { shot, half, turn, luck, sort } = this.scars[number]!, now = shot.locate?.();
        if (shot.locate && !now) {
            this.hide(number);
            return;
        }
        const { x, y, z } = now ?? shot, nx = now?.outX ?? shot.nx, ny = now?.outY ?? shot.ny, nz = now?.outZ ?? shot.nz;
        // Two directions along the surface: one level, the other one up.
        const flat = Math.hypot(nx, nz), ax = flat > 0.05 ? nz / flat : 1, az = flat > 0.05 ? -nx / flat : 0;
        const bx = ny * az, by = nz * ax - nx * az, bz = -ny * ax, cos = Math.cos(turn) * half * Math.SQRT2, sin = Math.sin(turn) * half * Math.SQRT2;
        for (let i = 0; i < 4; i++) {
            const a = [cos, -sin, -cos, sin][i], b = [sin, cos, -sin, -cos][i], at = (number * 4 + i) * 3;
            this.places.set([x + nx * ABOVE + ax * a + bx * b, y + ny * ABOVE + by * b, z + nz * ABOVE + az * a + bz * b], at);
            this.outs.set([nx, ny, nz], at);
            this.marks.set([i === 0 || i === 3 ? 1 : -1, i < 2 ? 1 : -1, sort, luck], (number * 4 + i) * 4);
        }
    }
    private show(): void {
        const { attributes } = this.geometry;
        for (const name of ['aPlace', 'aOut', 'aScar']) {
            attributes[name].needsUpdate = true;
        }
        this.geometry.setDrawRange(0, Math.min(MOST, this.next) * 6);
    }
}
