/**
 * Stands in for ground that the player has never seen. It paints nothing but fills the depth, so that the card can skip what
 * grows and stands there. It lies a little nearer to the camera than the ground: grass, stones and water are behind it.
 */
export const CURTAIN_VERTEX_SHADER = `
in vec3 position;
void main() {
    vec4 seen = viewMatrix * vec4(position, 1.0);
    // Whoever looks up what is at a pixel comes out this much too near: \`CURTAIN_MARGIN\` cells make up for it.
    seen.z += 300.0;
    gl_Position = projectionMatrix * seen;
}`;
export const CURTAIN_FRAGMENT_SHADER = `
void main() {
#ifndef SHADOW
    // Black that shines by itself: the light leaves it alone.
    writeSurface(vec3(0.0), vec3(0.0, 1.0, 0.0), 0.0, 1.0, 0);
#endif
}`;
/** So many cells next to the seen ones are painted as well: the edge of the shroud is soft, and hills throw shadows. */
export const CURTAIN_MARGIN = 3;
