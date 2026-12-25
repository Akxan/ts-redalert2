import type * as THREE from 'three';
import { createSpeck } from '@/engine/vfx/core/pieces/CornerList';
import type { SolidMaterial } from '../material/SolidMaterial';
import { PhaseBatch } from '../phase/PhasedFigures';
import { FigureBatch } from './FigureBatch';
import { FIGURE_LOOKS, type FigureLook } from './figureLooks';
import type { LoadedPack, Painted } from './ModelLibrary';
import type { Range } from './ModelPack';
import { createHeapSample } from './PieceHeap';
interface Sample {
    readonly mesh: THREE.Mesh;
    dispose(): void;
}
/** The numbers of a corner and of a figure lie in memory as they do for the real ones. */
const MAKERS: Record<FigureLook, (speck: LoadedPack, range: Range, material: SolidMaterial) => Sample> = {
    usual: (speck, range, material) => new FigureBatch(speck, range, material, range),
    piece: (speck, range, material) => new FigureBatch(speck, range, material, range),
    scar: (speck, range, material) => new FigureBatch(speck, range, material),
    heap: (_speck, _range, material) => createHeapSample(material),
    iron: (speck, range, material) => new FigureBatch(speck, range, material, range, true),
    ironedCoat: (speck, range, material) => new FigureBatch(speck, range, material, undefined, true),
    phased: (speck, _range, material) => new PhaseBatch(speck, material),
    site: (speck, range, material) => new FigureBatch(speck, range, material),
};
/**
 * One speck without any size for every look of a figure. Nobody ever sees them, but with them the graphics card knows how to draw
 * a wreck, a hull of iron or a building in blocks before there is the first one.
 */
export class FigureSamples {
    private readonly samples: Sample[] = [];
    private readonly materials: SolidMaterial[] = [];
    /**
     * @param group What is drawn goes in there
     * @param pack Any one of the match
     */
    constructor(group: THREE.Group, pack: LoadedPack, createMaterial: (painted: Painted, look: FigureLook) => SolidMaterial) {
        const speck = createSpeck(pack), range: Range = [0, speck.index.count];
        for (const look of Object.keys(FIGURE_LOOKS) as FigureLook[]) {
            const material = createMaterial(pack, look), sample = MAKERS[look](speck, range, material);
            sample.mesh.visible = false;
            group.add(sample.mesh);
            this.samples.push(sample);
            this.materials.push(material);
        }
    }
    dispose(): void {
        [...this.samples, ...this.materials].forEach((part) => part.dispose());
    }
}
