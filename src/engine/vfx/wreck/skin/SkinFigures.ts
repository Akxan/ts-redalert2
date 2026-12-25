import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import type { ModelPlaces } from "../../core/ModelPlaces";
import type { Fallen } from "../../core/WeatherCover";
import type { Solid } from "../solid/Solid";
import type { SkinMesh } from "./SkinMesh";
import { createSkinModel, getSkinOrigin, type SkinnedSolid } from "./SkinModel";
/** How a solid looks and where it is right now. */
export interface SkinPlace {
    /** Centre of the solid in the world. */
    x: number;
    y: number;
    z: number;
    /** From the space of the solid to the world, row by row. */
    rotation: ArrayLike<number>;
    /** Colour of the owner, 0xRRGGBB. */
    color?: number;
    /** All 0..1. */
    rust: number;
    mud: number;
    soot: number;
    heat: number;
    /** Share that a fire has eaten. */
    eaten: number;
    hasPower: boolean;
    /** See `Figure`. */
    isAfloat?: boolean;
    /** What the weather has left on it. */
    cover?: Readonly<Fallen>;
}
/** Pieces that were cut at the same time share a model, it goes when none of them is left. */
interface Batch {
    model: LoadedModel;
    users: number;
}
interface Dress {
    figure: Figure;
    batch: Batch;
    /** `Solid.changes` when it was made. */
    changes: number;
    /** Number of the last frame that showed it. */
    round: number;
    holder?: Holder;
}
/** What a solid is a part of. As long as it rests nobody has to show its solids again: they stay as they are. */
interface Holder {
    readonly isResting: boolean;
}
const matrix = new THREE.Matrix4(), offset = new THREE.Vector3(), hub = new THREE.Vector3(), axis = new THREE.Vector3(), along = new THREE.Vector3();
/** Shows solids that have the skin of a model. Every frame starts with `begin`, then follow all solids, then `end`. */
export class SkinFigures {
    private dresses = new Map<Solid, Dress>();
    private shown: { solid: SkinnedSolid; place: SkinPlace; holder?: Holder }[] = [];
    private round = 0;
    private version: number;
    constructor(private readonly models: ModelPlaces) {
        this.version = models.version;
    }
    get count(): number {
        return this.dresses.size;
    }
    begin(): void {
        this.round++;
        this.shown.length = 0;
        if (this.version !== this.models.version) {
            // The figures went with the view.
            this.version = this.models.version;
            this.dresses.clear();
            this.models.scarred.clear();
        }
    }
    show(solid: SkinnedSolid, place: SkinPlace, holder?: Holder): void {
        this.shown.push({ solid, place, holder });
    }
    /** Shows the blades of a rotor that turn too fast for a model, instead of `show`. */
    whirl(solid: SkinnedSolid, place: SkinPlace, { turns, speed }: { turns: number; speed: number }): void {
        const { mesh, mesh: { model: { def: { anims, parts } }, frame: { scale } }, triangles } = solid.skin;
        const part = mesh.parts[triangles[0]];
        const spin = Object.values(anims ?? {}).find((anim) => anim.kind === "spin" && anim.blades?.part === part);
        if (spin?.kind !== "spin" || !spin.blades) {
            return;
        }
        setTurn(solid, place);
        hub.set(0, 0, 0);
        for (let at = part; at >= 0; at = parts[at].parent) {
            const [x, y, z] = parts[at].pivot;
            hub.x += x;
            hub.y += y;
            hub.z += z;
        }
        hub.multiplyScalar(scale).applyMatrix4(matrix).add(findOrigin(solid, place));
        axis.set(...spin.axis).applyMatrix4(matrix);
        along.set(...spin.blades.from).applyMatrix4(matrix);
        this.models.whirl({ place: hub, axis, along, blades: spin.blades, scale, turns, speed });
    }
    end(): void {
        this.dress();
        for (const { solid, place, holder } of this.shown) {
            const dress = this.dresses.get(solid);
            if (dress) {
                dress.round = this.round;
                dress.holder = holder;
                put(dress.figure, solid, place);
            }
        }
        for (const [solid, dress] of this.dresses) {
            if (dress.round !== this.round && !dress.holder?.isResting) {
                this.undress(solid, dress);
            }
        }
    }
    clear(): void {
        this.dresses.forEach((dress, solid) => this.undress(solid, dress));
    }
    /** Makes models for everything that has none yet or looks different now. */
    private dress(): void {
        let fresh: Map<SkinMesh, Map<number | undefined, SkinnedSolid[]>> | undefined;
        for (const { solid, place: { color } } of this.shown) {
            const dress = this.dresses.get(solid);
            if (dress?.changes === solid.changes) {
                continue;
            }
            if (dress) {
                this.undress(solid, dress);
            }
            const { mesh } = solid.skin;
            fresh ??= new Map();
            const colors = fresh.get(mesh) ?? new Map<number | undefined, SkinnedSolid[]>(), same = colors.get(color);
            fresh.set(mesh, colors);
            if (same) {
                same.push(solid);
            }
            else {
                colors.set(color, [solid]);
            }
        }
        for (const colors of fresh?.values() ?? []) {
            for (const [color, solids] of colors) {
                const batch: Batch = { model: createSkinModel(solids), users: 0 };
                solids.forEach((solid, i) => {
                    const figure = this.models.show(batch.model, color);
                    if (figure) {
                        figure.state = String(i);
                        batch.users++;
                        solid.skin.scars?.length && this.models.scarred.set(figure, solid.skin.scars);
                        this.dresses.set(solid, { figure, batch, changes: solid.changes, round: this.round });
                    }
                });
            }
        }
    }
    private undress(solid: Solid, { figure, batch }: Dress): void {
        this.dresses.delete(solid);
        this.models.scarred.delete(figure);
        if (this.version === this.models.version) {
            this.models.remove(figure, this.version);
            if (!--batch.users) {
                this.models.forget(batch.model);
            }
        }
    }
}
/** Sets `matrix` to what turns the model of a solid into the world. */
function setTurn(solid: SkinnedSolid, { rotation: r }: SkinPlace): void {
    const { axes: a } = solid.skin.mesh.frame;
    const cell = (row: number, column: number) => r[row] * a[column] + r[row + 1] * a[column + 3] + r[row + 2] * a[column + 6];
    matrix.set(cell(0, 0), cell(0, 1), cell(0, 2), 0, cell(3, 0), cell(3, 1), cell(3, 2), 0, cell(6, 0), cell(6, 1), cell(6, 2), 0, 0, 0, 0, 1);
}
/** Where the origin of its model is in the world. */
function findOrigin(solid: SkinnedSolid, { x, y, z, rotation: r }: SkinPlace): THREE.Vector3 {
    const [front, left, up] = getSkinOrigin(solid);
    return offset.set(x + r[0] * front + r[1] * left + r[2] * up, y + r[3] * front + r[4] * left + r[5] * up, z + r[6] * front + r[7] * left + r[8] * up);
}
function put(figure: Figure, solid: SkinnedSolid, place: SkinPlace): void {
    const { rust, mud, soot, heat, eaten, hasPower, isAfloat = false, cover } = place;
    setTurn(solid, place);
    figure.turn.setFromRotationMatrix(matrix);
    figure.place.copy(findOrigin(solid, place));
    figure.scale = solid.skin.mesh.frame.scale;
    figure.rust = rust;
    figure.mud = mud;
    figure.soot = soot;
    figure.heat = heat;
    figure.eaten = eaten;
    figure.hasPower = hasPower;
    figure.isAfloat = isAfloat;
    if (cover) {
        figure.snow = cover.snow;
        figure.ice = cover.ice;
        figure.wet = cover.wet;
        figure.dust = cover.dust;
    }
}
