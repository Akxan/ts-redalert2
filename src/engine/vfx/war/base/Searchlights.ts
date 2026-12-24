import * as THREE from "three";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import type { VfxContext } from "../../core/VfxContext";
import type { LifeStage } from "../../life/LifeStage";
import { RibbonLayer, type Knot, type Strip } from "../smoke/RibbonLayer";
import type { Bases, Post } from "./Bases";
import type { Tremor } from "./Tremor";
/** Above the light of the sky, below what glows. */
const RENDER_ORDER = 7.5;
/** Lights on the screen for each quality tier. */
const LIMITS = [0, 0, 1, 2, 4, 5];
/** From this darkness on they are switched on. */
const DUSK = 0.42;
const LOOK_SECONDS = 1;
/** World units from the lamp to the lit place on the ground, and half of the angle that it sweeps. */
const NEAR = 900;
const FAR = 1500;
const SWEEP = 1.1;
/** Seconds for one way there and back. */
const PERIOD = 19;
const LENS = 10;
const SPOT = 130;
const SHADER = `
uniform float uPixel;
uniform float uSolid;
in vec2 vMap;
in vec4 vFlow;
in vec4 vDrift;
out vec4 fragColor;
void main() {
    vec2 way = uSolid > 0.5 ? vec2(0.0) : (floor(vMap) + 0.5 - vMap) * uPixel * vec2(1.0, -1.0);
    vec4 flow = vFlow + dFdx(vFlow) * way.x + dFdy(vFlow) * way.y;
    float body = max(0.0, 1.0 - flow.x * flow.x);
    float light = body * (1.0 - flow.z * 0.82) * flow.y;
    light = uSolid > 0.5 ? light : floor(light * 6.0 + 0.5) / 6.0;
    if (light <= 0.0) {
        discard;
    }
    fragColor = vec4(vec3(0.42, 0.44, 0.36) * light * vDrift.w, 1.0);
}`;
/** Searchlights that sweep the ground around a base when it is dark. */
export class Searchlights {
    private layer: RibbonLayer;
    private posts: Post[] = [];
    private clock = LOOK_SECONDS;
    private time = 0;
    private glow = 0;
    private knot: Knot = { x: 0, y: 0, z: 0, sideX: 0, sideY: 0, sideZ: 0, density: 1, lift: 0, glow: 0, soot: 0, driftX: 0, driftY: 0 };
    private strip: Strip = { x: 0, y: 0, z: 0, seed: 0, opacity: 1, red: 1, green: 1, blue: 1 };
    constructor(private ctx: VfxContext, private stage: LifeStage, private bases: Bases, private tremor: Tremor) {
        this.layer = new RibbonLayer(LIMITS[LIMITS.length - 1] * 2, {
            fragmentShader: SHADER, uniforms: {}, renderOrder: RENDER_ORDER, blendDst: THREE.OneFactor,
        });
        ctx.root.add(this.layer.mesh);
    }
    get count(): number {
        return this.glow > 0 ? this.posts.length : 0;
    }
    update(dt: number, gloom: number): void {
        const { ctx, layer } = this;
        this.time += dt;
        this.clock += dt;
        const isDark = gloom > DUSK;
        this.glow = Math.min(1, Math.max(0, this.glow + (isDark ? dt : -dt) * 0.7));
        if (this.clock >= LOOK_SECONDS) {
            this.clock = 0;
            this.posts = isDark || this.glow ? this.bases.find(({ rules, poweredTrait }) => !rules.isBaseDefense && poweredTrait?.isPoweredOn() !== false)
                .sort((a, b) => b.top.y - b.facade.site.y - a.top.y + a.facade.site.y).slice(0, LIMITS[ctx.quality.tier]) : [];
        }
        layer.begin();
        for (const post of this.glow ? this.posts : []) {
            if (post.building.isSpawned) {
                this.draw(post, Math.min(1, (gloom - DUSK) * 4 + 0.4));
            }
        }
        layer.end();
    }
    dispose(): void {
        this.layer.dispose();
    }
    private draw({ building, top, facade: { site }, phase }: Post, darkness: number): void {
        const { ctx, layer, knot, strip, stage, time } = this;
        const strength = this.glow * Math.max(0.3, darkness) * this.tremor.getLamp(building);
        const angle = phase * Math.PI * 2 + SWEEP * Math.sin((time / PERIOD + phase) * Math.PI * 2);
        const reach = NEAR + (FAR - NEAR) * (0.5 + 0.5 * Math.sin((time / PERIOD) * 1.7 * Math.PI * 2 + phase * 9));
        const x = site.x + Math.cos(angle) * reach;
        const z = site.z + Math.sin(angle) * reach;
        const y = ctx.ground.groundY(x, z);
        const axes = ctx.source.scene.camera.matrixWorld.elements;
        const alongX = x - top.x;
        const alongY = y - top.y;
        const alongZ = z - top.z;
        const sideX = alongY * axes[10] - alongZ * axes[9];
        const sideY = alongZ * axes[8] - alongX * axes[10];
        const sideZ = alongX * axes[9] - alongY * axes[8];
        const length = Math.hypot(sideX, sideY, sideZ) || 1;
        Object.assign(strip, { x: top.x, y: top.y, z: top.z, opacity: strength });
        layer.cut();
        for (const [lift, radius] of [[0, LENS], [1, SPOT]]) {
            knot.x = top.x + alongX * lift;
            knot.y = top.y + alongY * lift;
            knot.z = top.z + alongZ * lift;
            knot.sideX = (sideX / length) * radius;
            knot.sideY = (sideY / length) * radius;
            knot.sideZ = (sideZ / length) * radius;
            knot.lift = lift;
            layer.add(knot, strip);
        }
        const { pool, glow } = ctx.kit.sprites;
        const row = ctx.palette.row("steam");
        stage.lights.add(pool[1], 0, row, x, y, z, 1, 0, strength * 0.9, NEUTRAL_TINT, 0);
        stage.glow.add(glow[0], 0, row, top.x, top.y, top.z, 1, 0, strength, NEUTRAL_TINT, 40);
    }
}
