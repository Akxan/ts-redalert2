import * as THREE from 'three';

type Material = THREE.RawShaderMaterial;
interface FakeProgram {
    isReady(): boolean;
    diagnostics?: { runnable: boolean };
}

/** The part of the renderer that compiles shaders. `isBusy` is the graphics driver at work in the background. */
export function createFakeRenderer(accepts: (material: Material) => boolean = () => true) {
    const programs = new Map<unknown, { currentProgram?: FakeProgram }>();
    const compiled: Material[] = [];
    const fake = {
        isBusy: false,
        isLost: false,
        compiled,
        properties: {
            get(material: unknown) {
                if (!programs.has(material)) {
                    programs.set(material, {});
                }
                return programs.get(material)!;
            },
        },
        getContext: () => ({ isContextLost: () => fake.isLost }),
        compile({ material }: { material: Material }) {
            compiled.push(material);
            fake.properties.get(material).currentProgram = { isReady: () => !fake.isBusy };
        },
        /** Three.js looks for errors when a shader is used for the first time. */
        draw(root: THREE.Object3D) {
            const { material } = root.children[0] as THREE.Mesh<THREE.BufferGeometry, Material>;
            const entry = fake.properties.get(material);
            entry.currentProgram ??= { isReady: () => true };
            entry.currentProgram.diagnostics = accepts(material) ? undefined : { runnable: false };
        },
        /** A restored GL context comes with nothing. */
        forget() {
            programs.clear();
        },
    };
    return fake as typeof fake & THREE.WebGLRenderer;
}
