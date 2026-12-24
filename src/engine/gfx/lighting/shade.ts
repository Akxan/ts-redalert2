import * as THREE from "three";
/** Colour of the shadows on the battlefield, and in `w` how strong they are: 1 in bright sun. The weather sets it. */
export const shade = { value: new THREE.Vector4(0, 0, 0, 1) };
/** For materials that show nothing but shadows. */
export const shadeShader = {
    parsFrag: `
#ifdef SHADE
uniform vec4 shade;
#endif
`,
    frag: `
#ifdef SHADE
  diffuseColor = vec4( shade.rgb, shade.a * diffuseColor.a );
#endif
`,
};
