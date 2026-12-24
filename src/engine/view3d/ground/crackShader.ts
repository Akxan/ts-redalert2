/**
 * Cracks in the walls of cliffs and the light colour of fresh breaks, see `RockMap`. Painted by the shader of the walls over its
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
 * Pieces into which rock breaks. x: units to the nearest edge between two of them, y: a number for this edge, z: one for the piece,
 * w: how far up in the piece, -1 to 1.
 */
vec4 pieceAt(vec2 p, vec2 size, int kind) {
    vec2 q = p / size;
    ivec2 base = ivec2(floor(q));
    float first = 9.0, second = 9.0;
    vec4 own = vec4(0.0), other = vec4(0.0);
    vec2 near = vec2(0.0), far = vec2(0.0);
    for (int i = 0; i < 9; i++) {
        ivec2 cell = base + ivec2(i % 3, i / 3) - 1;
        vec4 r = dice(cell + kind);
        vec2 way = q - vec2(cell) - 0.1 - 0.8 * r.xy;
        float dist = dot(way, way);
        if (dist < first) {
            second = first;
            other = own;
            far = near;
            first = dist;
            own = r;
            near = way;
        }
        else if (dist < second) {
            second = dist;
            other = r;
            far = way;
        }
    }
    // To the line that is as far from one middle as from the other.
    vec2 across = near - far;
    float edge = (second - first) * 0.5 / max(0.001, length(across / size));
    return vec4(edge, fract((own.z + other.z) * 5.37), own.w, clamp(near.y * 1.6, -1.0, 1.0));
}
/**
 * edge: units to the joints around a block, own: a number for every block, fine: noise.
 */
vec3 paintCracks(vec3 color, vec2 rock, float along, float high, float edge, float own, vec4 fine) {
    float pixel = max(1.0, length(vec4(dFdx(along), dFdy(along), dFdx(high), dFdy(high))));
    color *= mix(vec3(1.0), vec3(1.32, 1.25, 1.14), 0.8 * rock.y);
    if (rock.x < 0.01) {
        return color;
    }
    // Fissures run through all layers between slabs that are higher than wide. Few and thin at first, near the hit, in the end they meet everywhere.
    vec4 slow = textureLod(uNoise, vec2(along + 700.0, high) / 2100.0, 0.0), bent = textureLod(uNoise, vec2(along, high + 300.0) / 760.0, 0.0);
    vec2 p = vec2(along, high) + (slow.ra - 0.5) * vec2(130.0, 60.0) + (bent.rb - 0.5) * vec2(44.0, 60.0);
    vec4 slab = pieceAt(p, vec2(150.0, 205.0), 4711), chip = pieceAt(p, vec2(47.0, 40.0), 977);
    float strain = rock.x * 1.5 - 0.5 * slab.y - 0.06, wide = strain * 12.5 * (0.45 + 0.75 * slow.g), beside = smoothstep(40.0, 6.0, slab.x) * clamp(strain * 5.0, 0.0, 1.0);
    float fray = rock.x * (0.2 + 0.9 * beside) - 0.62 * chip.y, thin = min(3.4, fray * 9.0);
    // No slab stands quite as straight as before, and at their edges shards have dropped out: fresh rock in the shade of its upper rim.
    color *= 1.0 + (slab.z - 0.5) * 0.55 * clamp(rock.x * 1.6 - 0.25, 0.0, 1.0);
    if (chip.z < (rock.x - 0.2) * 0.62 * beside) {
        color = mix(color, dot(color, vec3(0.36, 0.42, 0.22)) * vec3(1.4, 1.3, 1.14), 0.85) * mix(1.12, 0.4, smoothstep(-0.1, 0.8, chip.w));
    }
    // The joints of its blocks open as well.
    float open = clamp((rock.x * 1.15 - own * 0.95 - (fine.r - 0.5) * 0.3) * 3.0, 0.0, 1.0);
    color *= edge < 3.0 * open ? 0.6 : 1.0;
    if (thin > 0.4) {
        color *= mix(1.0, 0.36, clamp((thin - chip.x) / pixel + 0.5, 0.0, 1.0) * min(1.0, thin * 2.0 / pixel));
    }
    if (wide > 0.5) {
        // Broken lips catch the light, inside it is dark.
        color *= slab.x > wide && slab.x < wide + max(4.0, pixel) ? 1.0 + 0.4 * min(1.0, strain * 2.0) : 1.0;
        color *= mix(1.0, mix(0.09, 0.26, smoothstep(wide * 0.3, wide, slab.x)), clamp((wide - slab.x) / pixel + 0.5, 0.0, 1.0) * min(1.0, wide * 2.4 / pixel));
    }
    return color;
}`;
