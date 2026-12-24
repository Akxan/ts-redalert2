/**
 * Cracks in the walls of cliffs and the light colour of fresh breaks, see `RockMap`. Painted by `WALL_FRAGMENT_SHADER` over its
 * blocks. Along the wall the values of one cell go over into those of the next.
 */
export const CRACK_SHADER = `
uniform sampler2D uRock;
uniform vec2 uRockScale;
/** How far the wall has cracked and how fresh it is. The cell above it cracks, the one below has sunk. Side is the way out of the wall. */
vec2 rockAt(vec2 cell, vec3 side, vec3 point) {
    vec2 at = side.x != 0.0 ? vec2(cell.x + 0.5, point.z / 256.0) : vec2(point.x / 256.0, cell.y + 0.5);
    return vec2(textureLod(uRock, at * uRockScale, 0.0).r, textureLod(uRock, (at + side.xz) * uRockScale, 0.0).g);
}
/**
 * edge: units to the joints around a block, own: a number for every block, fine: noise.
 */
vec3 paintCracks(vec3 color, vec2 rock, float along, float high, float edge, float own, vec4 fine) {
    color *= mix(vec3(1.0), vec3(1.32, 1.25, 1.14), 0.8 * rock.y);
    if (rock.x < 0.01) {
        return color;
    }
    // The joints open, around a few blocks first and in the end around all of them. Then fissures run through all layers.
    float open = clamp((rock.x * 1.15 - own * 0.95 - (fine.r - 0.5) * 0.3) * 3.0, 0.0, 1.0);
    float run = textureLod(uNoise, vec2(along + high * 0.35, high * 0.5) / 2600.0, 0.0).g;
    float wide = 0.05 * smoothstep(0.4, 0.8, rock.x) * (0.35 + fine.g);
    color *= open > 0.5 ? 0.84 + 0.3 * own : 1.0;
    return color * (abs(run - 0.5) < wide ? 0.16 : edge < 4.6 * open ? 0.3 : 1.0);
}`;
