const color = (value: number): string => `vec3(${[16, 8, 0].map((shift) => ((value >> shift & 255) / 255).toFixed(3)).join(', ')})`;
/** GLSL: a ramp of eight colours, dark to light, as an array. */
export function tones(name: string, ramp: readonly number[]): string {
    return `const vec3 ${name}[8] = vec3[8](${ramp.map(color).join(', ')});`;
}
