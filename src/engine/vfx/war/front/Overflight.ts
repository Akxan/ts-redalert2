import * as THREE from "three";
import { shade } from "@/engine/gfx/lighting/shade";
import type { VfxContext } from "../../core/VfxContext";
import { QuadLayer } from "../../weather/layers/WeatherLayer";
import type { Horizon } from "./Horizon";
/** Like the shadows of smoke, over everything on the ground. */
const RENDER_ORDER = 5.06;
const MAX_PLANES = 7;
/** Seconds until the first formation comes, and between two of them in a quiet and in a long war. */
const FIRST = 48;
const CALM_PAUSE = 210;
const HOT_PAUSE = 95;
const SPEED = 780;
/** Tiles from the middle of the view where they appear and vanish. */
const START = 46;
/** World units behind and beside the leader for every place in the wedge. */
const BACK = 620;
const ASIDE = 720;
/** Length of the trails that the planes leave in the sky. */
const TRAIL = 3400;
const SHADER = `
uniform float uPixel;
uniform float uSolid;
uniform vec4 uShade;
in vec2 vMap;
in vec2 vPart;
out vec4 fragColor;
float soft(float inside) {
    return clamp(inside / 34.0 + 0.5, 0.0, 1.0);
}
void main() {
    vec2 way = uSolid > 0.5 ? vec2(0.0) : (floor(vMap) + 0.5 - vMap) * uPixel * vec2(1.0, -1.0);
    vec2 part = vPart + mat2(dFdx(vPart), dFdy(vPart)) * way;
    float side = abs(part.y);
    float hull = soft(min(27.0 - side, min(230.0 - part.x, part.x + 250.0)));
    float wing = soft(min(350.0 - side, min(70.0 - side * 0.22 - part.x, part.x + 45.0 - side * 0.05)));
    float tail = soft(min(125.0 - side, min(-180.0 - side * 0.25 - part.x, part.x + 245.0)));
    float engines = soft(min(16.0 - min(abs(side - 125.0), abs(side - 235.0)), min(105.0 - part.x, part.x + 20.0)));
    float shade = max(max(hull, wing), max(tail, engines));
    float behind = -(part.x + 40.0) / ${TRAIL}.0;
    if (behind > 0.0) {
        float stripe = soft(10.0 + behind * 46.0 - min(abs(side - 125.0), abs(side - 235.0)));
        shade = max(shade, stripe * 0.42 * (1.0 - behind) * (1.0 - behind));
    }
    shade = uSolid > 0.5 ? shade : floor(shade * 5.0 + 0.5) / 5.0;
    if (shade <= 0.0) {
        discard;
    }
    // Closed clouds leave no light for shadows from above them.
    fragColor = vec4(0.0, 0.0, 0.0, 1.0 - shade * 0.38 * smoothstep(0.5, 0.95, uShade.w));
}`;
/** Bombers cross the map high above the clouds. One sees only their shadows, and those of their trails. */
export class Overflight {
    private layer: QuadLayer;
    private planes = Array.from({ length: MAX_PLANES }, () => new THREE.Vector4());
    private heading = new THREE.Vector2(1, 0);
    private floor = { value: 0 };
    private pause = FIRST;
    private count = 0;
    private x = 0;
    private z = 0;
    private way = 0;
    private wobble = 0;
    constructor(private ctx: VfxContext, private horizon: Horizon) {
        this.layer = new QuadLayer({
            vertexShader: `
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform vec4 uPlanes[${MAX_PLANES}];
uniform vec2 uHeading;
uniform float uFloor;
uniform vec2 uViewport;
uniform vec4 uOrigin;
uniform float uPixel;
in vec2 corner;
out vec2 vMap;
out vec2 vPart;
void main() {
    vPart = vec2(mix(-${TRAIL}.0, 260.0, corner.x), mix(-380.0, 380.0, corner.y));
    vec2 place = uPlanes[gl_InstanceID].xy + uHeading * vPart.x + vec2(-uHeading.y, uHeading.x) * vPart.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(place.x, uFloor, place.y, 1.0);
    vec2 window = (gl_Position.xy / gl_Position.w * 0.5 + 0.5) * uViewport;
    vMap = vec2(window.x - uOrigin.z, uOrigin.w - window.y) / uPixel;
}`,
            fragmentShader: SHADER, renderOrder: RENDER_ORDER, depthTest: false,
            uniforms: { uPlanes: { value: this.planes }, uHeading: { value: this.heading }, uFloor: this.floor, uShade: shade },
        });
        ctx.root.add(this.layer.mesh);
    }
    get isUnderway(): boolean {
        return this.count > 0;
    }
    /** A formation sets out from the front and flies over the view. */
    start(): void {
        const { random, signals } = this.ctx;
        this.count = random.int(2, 3) * 2 + 1;
        const { x, z } = this.horizon.locate(START, random.spread(START * 0.6));
        this.x = x;
        this.z = z;
        const goal = this.horizon.locate(0, random.spread(8));
        this.heading.set(goal.x - this.x, goal.z - this.z).normalize();
        this.way = 0;
        signals.farAction.emit({ kind: "planes", x: this.x, z: this.z, strength: 0.7 });
    }
    update(dt: number, tension: number, isAllowed: boolean): void {
        const { ctx, heading, planes } = this;
        const { view, ground, random } = ctx;
        this.pause -= dt;
        if (!this.count && this.pause <= 0) {
            this.pause = random.range(0.7, 1.4) * (CALM_PAUSE + (HOT_PAUSE - CALM_PAUSE) * tension);
            if (isAllowed) {
                this.start();
            }
        }
        if (this.count) {
            this.way += SPEED * dt;
            this.wobble += dt;
            const total = START * 2 * 256 + TRAIL + BACK * 3;
            if (this.way > total) {
                this.count = 0;
            }
            for (let i = 0; i < this.count; i++) {
                const rank = Math.ceil(i / 2);
                const back = this.way - rank * BACK + Math.sin(this.wobble * 0.5 + i) * 40;
                const aside = rank * (i % 2 ? ASIDE : -ASIDE) + Math.sin(this.wobble * 0.4 + i * 2) * 35;
                planes[i].set(this.x + heading.x * back - heading.y * aside, this.z + heading.y * back + heading.x * aside, 0, 0);
            }
            const middle = this.horizon.locate(0, 0);
            this.floor.value = ground.groundY(middle.x, middle.z);
        }
        this.layer.show(this.count && view.zoom > 0 ? this.count : 0);
    }
    dispose(): void {
        this.layer.dispose();
    }
}
