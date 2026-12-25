import * as THREE from 'three';

type Material = THREE.RawShaderMaterial;
interface FakeProgram {
    isReady(): boolean;
    program: Material;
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
        getContext: () => ({
            isContextLost: () => fake.isLost, getProgramParameter: (program: Material) => accepts(program), getProgramInfoLog: () => 'refused',
        }),
        compile({ material }: { material: Material }) {
            compiled.push(material);
            fake.properties.get(material).currentProgram = { isReady: () => !fake.isBusy, program: material };
        },
        draw(root: THREE.Object3D) {
            const { material } = root.children[0] as THREE.Mesh<THREE.BufferGeometry, Material>;
            fake.properties.get(material).currentProgram ??= { isReady: () => true, program: material };
        },
        /** A restored GL context comes with nothing. */
        forget() {
            programs.clear();
        },
    };
    return fake as typeof fake & THREE.WebGLRenderer;
}
