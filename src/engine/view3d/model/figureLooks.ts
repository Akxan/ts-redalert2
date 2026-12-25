import * as THREE from 'three';
import type { SolidShader } from '../material/SolidMaterial';
/**
 * All ways to draw a figure or something that lies on it. Each of them is a shader of its own. Whoever adds one adds its sample
 * to `FigureSamples`, where the graphics card learns them all before the match begins.
 */
export const FIGURE_LOOKS = {
    usual: { canBeClosed: true },
    /** Pieces that were cut out of a model show their inside too. */
    piece: { side: THREE.DoubleSide, defines: { PIECE: '' } },
    /** Marks on such a piece. */
    scar: { defines: { PIECE: '' } },
    /** Many of them in one draw call. */
    heap: { side: THREE.DoubleSide, defines: { PIECE: '', HEAP: '' } },
    /** Figures of iron break, and show their inside then. */
    iron: { side: THREE.DoubleSide, defines: { IRON: '' } },
    /** Marks on a hull, wherever there is no iron over them. */
    ironedCoat: { defines: { IRON: '', COAT: '' } },
    /** On its way through time. */
    phased: { side: THREE.DoubleSide, defines: { PHASE: '' } },
    /** Goes up in blocks or comes down. One sees into it. */
    site: { side: THREE.DoubleSide, defines: { SITE: '' } },
} satisfies Record<string, Partial<SolidShader>>;
export type FigureLook = keyof typeof FIGURE_LOOKS;
