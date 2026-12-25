import { Surface } from '@/engine/vfx/core/GroundModel';
/**
 * GLSL: land that radiation has killed. A dark crust full of cracks, and in the cracks and hollows seethes what glows.
 * Expects the painter of the land, POISON_UNIFORMS, COVER_UNIFORMS and `hollow(p)`.
 */
export const POISON_PAINTER = `
/**
 * How dead the land is here, 0..1: some patches go first, others hold out for a while. What grows on it again is short.
 * Around it is a belt in which all that grows is ill.
 */
float witheredAt(vec2 p, vec4 poison) {
    float need = 0.08 + 0.44 * noiseAt(p + 640.0, 1500.0).g + 0.2 * noiseAt(p, 460.0).b;
    float healed = poison.b > 0.0 ? smoothstep(0.0, 0.2, poison.b * 1.35 - 0.8 * noiseAt(p + 99.0, 2600.0).r - 0.25 * landFine.b) : 0.0;
    landHealing = healed * (1.0 - poison.b * poison.b) * smoothstep(0.25, 0.45, poison.g);
    landSick = smoothstep(0.0, 0.32, poison.g * 1.1 - 0.35 * need) * (1.0 - healed);
    return smoothstep(0.0, 0.42, poison.g * 1.22 - need) * (1.0 - healed);
}
/**
 * The poison where it stands: black skins of scum drift on it and tear, and in the seams between them it is nearly white.
 * @param level 0..1, how much of it there is
 * @param deep  0 at its edge .. 1
 * @return How hot it glows, see poisonColor
 */
float seethe(vec2 p, float level, float deep) {
    float turn = noiseAt(p - vec2(4.0, 8.0) * uTime, 900.0).g;
    float hot = 0.52 + 0.2 * level + 0.4 * smoothstep(0.35, 0.75, turn) * (0.4 + 0.6 * level);
#if DETAIL > 0
    vec2 flow = p + vec2(6.0, 4.0) * uTime + (noiseAt(p + vec2(7.0, -5.0) * uTime, 1150.0).rg - 0.5) * 170.0;
    vec2 scum = plateAt(flow, 120.0);
    float edge = scum.x * BRUSH, open = 5.0 + 26.0 * smoothstep(0.35, 0.8, turn) * (0.35 + 0.65 * level) + 9.0 * (1.0 - deep);
    float skin = smoothstep(open - 3.0, open + 5.0, edge);
    float dull = 0.16 + 0.2 * level * exp(-max(0.0, edge - open) / 14.0) + 0.06 * (scum.y - 0.5);
    hot += 0.12 * exp(-edge / 6.0);
#else
    float skin = smoothstep(0.42, 0.56, noiseAt(p + vec2(6.0, 4.0) * uTime, 420.0).r + 0.3 * (1.0 - deep) - 0.5 * (turn - 0.5)), dull = 0.2;
#endif
    float heat = mix(hot, dull, skin * (0.94 - 0.3 * turn));
#if DETAIL > 1
    // Blisters swell in it and burst: a thin bright dome, then a ring that runs out.
    vec2 cell = floor(p / 46.0);
    vec4 own = dice(ivec2(cell) + 4801);
    float beat = uTime * (0.3 + 0.5 * own.x) + own.y * 9.0;
    vec4 r = dice(ivec2(cell) + 173 * int(beat));
    if (r.w < 0.42) {
        float age = fract(beat), size = 5.0 + 11.0 * r.z, far = length(p - (cell + 0.34 + 0.32 * r.xy) * 46.0);
        heat = age < 0.78 ? max(heat, 0.85 * smoothstep(0.22, 0.0, abs(far / (size * smoothstep(-0.2, 0.7, age)) - 0.9)))
            : heat + 0.7 * smoothstep(0.35, 0.0, abs(far / (size * (0.4 + 2.6 * age - 1.4)) - 1.0)) * (1.0 - age) * 4.0;
    }
#endif
    return heat * smoothstep(0.0, 0.22, level);
}
/** Blisters in a crust that was soft for a moment. Some have burst, and one looks into them. */
void blister(vec2 p, float size, float share, float level, inout vec3 color, inout vec3 normal, inout float heat) {
    vec2 cell = floor(p / size);
    vec4 r = dice(ivec2(cell) + 2741);
    if (r.w > share) {
        return;
    }
    float radius = size * (0.13 + 0.21 * r.z);
    vec2 way = (p - (cell + 0.36 + 0.28 * r.xy) * size) / radius;
    float far = length(way) + (landGrain - 0.5) * 0.08;
    if (far > 1.25) {
        return;
    }
    float side = dot(way, SUNWARD);
    if (fract(r.z * 7.3) > 0.56) {
        // A thin bright rim, then black.
        float hole = smoothstep(0.86, 0.7, far);
        color *= 1.0 + 0.7 * smoothstep(0.3, 0.0, abs(far - 0.95)) * (0.7 - side);
        color = mix(color, vec3(0.018, 0.012, 0.024), hole);
        heat = max(heat, hole * level * (0.35 + 0.75 * smoothstep(0.8, 0.1, far)));
        normal.xz -= way * 0.6 * smoothstep(1.2, 0.8, far) * (1.0 - hole);
    }
    else {
        color *= 1.0 + 0.55 * side * smoothstep(1.1, 0.6, far) - 0.5 * smoothstep(0.75, 1.0, far) * smoothstep(1.25, 1.0, far);
        normal.xz += way * 0.8 * smoothstep(1.05, 0.7, far);
        heat = max(heat, 0.3 * level * smoothstep(1.0, 0.0, far));
    }
}
/** Ash that the wind has carried out of it onto the bare ground around. */
vec3 ashOver(vec3 color) {
    return mix(color, dot(color, vec3(0.3, 0.55, 0.15)) * vec3(0.68, 0.63, 0.65), (0.25 + 0.4 * landFine.g) * landSick * (1.0 - landKilled));
}
/** What of the light is seen on the picture: its colour times its strength. */
vec3 shining(float heat) {
    return poisonColor(clamp(heat, 0.0, 1.0)) * clamp(heat * 1.2, 0.0, 1.0);
}
/**
 * The dead ground between and below what stands on it.
 * @param kind   of the ground
 * @param hold   how much of its picture stays, 0..1
 * @param poison see uPoison
 * @param shine  light that comes out of it
 */
void poisonFloor(vec2 p, int kind, float hold, vec4 poison, inout vec3 color, inout vec3 normal, inout float gloss, inout vec3 shine) {
    vec4 lumps = noiseAt(p + 333.0, 1900.0), broad = noiseAt(p + 1700.0, 5300.0), fine = noiseAt(p + 57.0, 520.0);
    bool isHard = kind == HARD_KIND, isSand = kind == ${Surface.Sand};
    float dead = landKilled, breath = breathAt(p), ring = poison.r > 0.0 ? ringAt(p + (fine.rg - 0.5) * 130.0) : 0.0;
    float level = poison.r > 0.0 ? clamp(poison.r * (1.0 + 0.14 * breath) + 0.4 * poison.a + 0.5 * ring, 0.0, 1.0) : 0.0;
    // Large plates with ragged edges. The poison finds the joints of a road.
    vec2 bent = p + (lumps.rg - 0.5) * 190.0 + (fine.rg - 0.5) * 46.0;
    vec2 plate = plateAt(bent, 430.0);
    float gap = plate.x * BRUSH;
    if (isHard) {
        vec2 joint = (0.5 - abs(fract(p / 128.0) - 0.5)) * 128.0;
        gap = min(gap, min(joint.x, joint.y) + 26.0 * smoothstep(0.42, 0.62, broad.b));
    }
    float wide = dead * (1.2 + 6.0 * lumps.g + 26.0 * dead * smoothstep(0.42, 0.85, broad.r * 0.55 + lumps.g * 0.45)) * (isHard ? 0.45 : 1.0);
    // Never thinner than what the picture can show, only fainter then.
    float least = 0.75 * uPixel3.x, seen = min(1.0, (wide + 0.6) / least);
    wide = max(wide, least);
    float inside = 1.0 - smoothstep(wide * 0.8, wide + 2.5, gap);
    float tone = 2.1 + (dot(color, vec3(0.32, 0.5, 0.18)) - 0.3) * 1.6 + (lumps.b - 0.5) * 2.2 + (plate.y - 0.5) * 1.1 + (fine.b - 0.5) * 1.7 + (landGrain - 0.5) * 0.6
        + 1.5 * smoothstep(wide + 20.0, wide + 3.0, gap);
    float thin = 0.0;
#if DETAIL > 0
    float line = max(2.6, 0.9 * uPixel3.x);
    thin = (1.0 - smoothstep(line * 0.35, line * 1.5, plateAt(bent * 1.07 + 700.0, 128.0).x * BRUSH)) * smoothstep(0.3, 0.55, lumps.g + 0.2 * fine.r)
        * min(1.0, 2.6 / uPixel3.x + 0.25);
    tone -= 1.6 * thin;
#endif
    // The warmth of the sun would make mere earth of it.
    vec3 crust = blend(BLIGHT, tone) * vec3(0.8, 0.77, 0.9);
    // Heat has turned sand into dull glass.
    float glass = isSand ? smoothstep(0.5, 0.62, lumps.r * 0.6 + fine.g * 0.4) : 0.0;
    crust = mix(crust, vec3(0.30, 0.36, 0.31) * (0.4 + 0.13 * tone), 0.75 * glass);
    // It has stood in the hollows. Where it was, salts are left on a black bottom.
    float low = hollow(p) + 0.03 * fine.r, full = isHard ? 0.27 : isSand ? 0.3 : 0.33, depth = full * sqrt(level) - low;
    float shore = full * dead - low;
    crust = mix(crust, vec3(0.62, 0.58, 0.33) * (0.55 + 0.5 * fine.g), 0.5 * smoothstep(0.045, 0.0, abs(shore - 0.012)) * smoothstep(0.3, 0.6, fine.b + 0.2 * landGrain));
    crust *= 1.0 - 0.45 * smoothstep(0.0, 0.08, shore);
    color = mix(color, crust, dead * (1.0 - hold));
    gloss = mix(gloss, 0.12 + 0.6 * glass, dead * (1.0 - hold));
    normal = normalize(normal + vec3(fract(plate.y * 5.7) - 0.5, 0.0, fract(plate.y * 11.3) - 0.5) * 0.42 * dead * (1.0 - inside));
    // The cracks light up one by one and go out one by one, the light sinks into them.
    float lit = clamp(level * 2.1 - 0.05 - 0.6 * broad.g - 0.25 * lumps.b, 0.0, 1.0) * smoothstep(0.25, 0.7, dead);
    float heat = 0.0, halo = 0.0, cold = 0.0, fringe = 0.0;
#if DETAIL > 1
    blister(p, isHard ? 58.0 : 104.0, dead * (isHard ? 0.42 : 0.1), lit, color, normal, heat);
#endif
    color = mix(color, vec3(0.022, 0.014, 0.03), inside * seen * dead);
    if (lit > 0.0) {
        float hot = max(least, wide * (0.3 + 0.7 * lit)), away = max(0.0, gap - wide);
        heat = max(heat, lit * seen * (1.0 - smoothstep(hot * 0.8, hot + 2.5, gap)) * (0.55 + 0.55 * lit * smoothstep(hot, 0.0, gap)));
        heat = max(heat, thin * smoothstep(0.45, 1.0, lit) * smoothstep(150.0, 20.0, away) * (0.2 + 0.45 * level));
        // It lies on the crust beside the cracks, and above the worst places the air itself shimmers.
        halo = lit * (seen * 0.6 * exp(-away / (8.0 + 14.0 * lit)) + 0.34 * level * exp(-away / 85.0)) * (1.0 - inside);
        // Further away from it the light turns cold.
        fringe = 0.75 * smoothstep(12.0, 70.0, away) * smoothstep(0.3, 0.8, level);
        cold = smoothstep(0.55, 0.95, level) * smoothstep(0.45, 0.7, noiseAt(p + vec2(9.0, 6.0) * uTime, 1700.0).r) * exp(-away / 40.0) * (1.0 - inside);
    }
    if (level > 0.0 && depth > -0.075) {
        float pool = smoothstep(0.0, 0.012, depth) * smoothstep(0.3, 0.8, dead), shines = level * smoothstep(-0.075, 0.0, depth);
        color = mix(color, vec3(0.03, 0.022, 0.035), 0.9 * smoothstep(-0.06, 0.0, depth) * dead);
        if (pool > 0.0) {
            heat = mix(heat, seethe(p, level, smoothstep(0.0, 0.09, depth)), pool);
            gloss = mix(gloss, 0.75, pool);
        }
        halo = halo * (1.0 - pool) + 0.6 * shines * (1.0 - pool);
        cold *= 1.0 - pool;
    }
    shine = max(shine, shining(heat) + mix(poisonColor(0.5), uPoisonLight[3], fringe) * halo * (0.22 + 0.43 * (color.r + color.g + color.b)) + uPoisonLight[3] * 0.42 * cold * (0.8 + 0.3 * breath)
        + poisonColor(0.8) * 0.5 * ring * ring * ring * (0.4 + landGrain));
}
/** Water in a hollow or a crater: cloudy at first, then it is nothing but poison. */
void poisonPool(vec2 p, float water, vec4 poison, inout vec3 color, inout float gloss, inout vec3 shine) {
    float level = clamp(poison.r * (1.0 + 0.14 * breathAt(p)) + 0.4 * poison.a, 0.0, 1.0), scum = noiseAt(p + vec2(3.0, 2.0) * uTime, 800.0).g;
    vec3 dead = mix(vec3(0.105, 0.1, 0.075), vec3(0.36, 0.34, 0.2), smoothstep(0.5, 0.72, scum)) * (0.7 + 0.6 * landFine.g);
    color = mix(color, dead, 0.85 * landKilled);
    gloss *= 1.0 - 0.4 * landKilled * smoothstep(0.5, 0.72, scum);
    if (level > 0.01) {
        float share = smoothstep(0.0, 0.55, level) * landKilled;
        shine = max(shine, shining(seethe(p, level, min(1.0, water * 0.08)) * share) + uPoisonLight[3] * 0.4 * smoothstep(0.5, 1.0, level) * smoothstep(0.55, 0.35, scum));
    }
}`;
/**
 * GLSL: dead water. It is cloudy and hardly glitters, scum drifts on it and piles up at the banks, and what glows in its depth is
 * the light of particles that are faster than light. Expects the painter of the water and POISON_UNIFORMS.
 */
export const POISONED_WATER = `
#if WATER_DETAIL > 2
/** Fish that drift belly up: how much of one covers this place, and its tone. */
vec2 deadFish(vec2 p) {
    vec2 cell = floor(p / 230.0);
    vec4 r = waterRandom(ivec2(cell), 97);
    if (r.w > 0.2) {
        return vec2(0.0);
    }
    float turn = r.x * 6.28 + 0.25 * sin(uTime * 0.31 + r.y * 20.0), size = 7.0 + 5.0 * r.z;
    vec2 way = p - (cell + 0.25 + 0.5 * r.yz) * 230.0 - vec2(sin(uTime * 0.23 + r.x * 9.0), cos(uTime * 0.19 + r.y * 9.0)) * 7.0;
    way = vec2(way.x * cos(turn) + way.y * sin(turn), way.y * cos(turn) - way.x * sin(turn)) / size;
    float belly = length(way * vec2(0.72, 2.5)), tail = max(abs(way.x + 1.65) * 2.6, abs(way.y) / max(0.08, -way.x - 1.2) * 1.1);
    return vec2(max(smoothstep(1.08, 0.9, belly), smoothstep(1.1, 0.9, tail)), 0.62 + 0.38 * smoothstep(0.9, 0.2, belly));
}
#endif
/** @return light that comes out of the water */
vec3 poisonWater(vec2 p, Bank bank, inout Water water) {
    vec4 poison = poisonAt(p);
    if (poison.g <= 0.0) {
        return vec3(0.0);
    }
    vec4 broad = textureLod(uNoise, (p + uTime * vec2(5.0, 3.0)) / 4300.0, 0.0), fine = textureLod(uNoise, (p + uTime * vec2(3.0, 4.0)) / 1050.0, 0.0);
    float healed = smoothstep(0.0, 0.25, poison.b * 1.3 - broad.r), breath = breathAt(p);
    float dead = smoothstep(0.0, 0.45, poison.g * 1.25 - 0.08 - 0.4 * broad.g) * (1.0 - healed);
    float level = clamp(poison.r * (1.0 + 0.16 * breath) + 0.4 * poison.a + (poison.r > 0.0 ? 0.6 * ringAt(p) : 0.0), 0.0, 1.0);
    // All of its blue is gone, and a film of oil lies on it.
    float tone = clamp(dot(water.color, vec3(0.3, 0.59, 0.11)) * 0.92 - 0.05 + (fine.g - 0.5) * 0.18, 0.0, 1.0);
    vec4 film = textureLod(uNoise, (p + (broad.rg - 0.5) * 900.0 + uTime * vec2(6.0, 4.0)) / 1700.0, 0.0);
    vec3 cloudy = mix(vec3(0.03, 0.034, 0.036), vec3(0.36, 0.35, 0.25), tone) + 0.04 * sin((film.r * 7.0 + broad.b * 2.0) * 3.14 + vec3(0.0, 2.1, 4.2)) * smoothstep(0.5, 0.75, film.g);
    // Mats of what has died in it, torn into flakes, and dirty foam at the banks that does not melt any more.
    float lace = abs(textureLod(uNoise, (p + uTime * vec2(3.0, 4.0)) / 330.0, 0.0).g - 0.5), grip = smoothstep(0.7, 0.84, broad.b * 0.55 + fine.r * 0.45);
    float flake = smoothstep(0.02, 0.3, grip) * smoothstep(0.03, 0.09, abs(textureLod(uNoise, (p + uTime * vec2(5.0, 3.5)) / 540.0, 0.0).r - 0.5) + 0.05 * grip);
    float shore = bank.shore + (fine.g - 0.5) * 90.0 - 14.0 * breath;
    float foam = smoothstep(96.0, 10.0, shore) * smoothstep(0.0, 0.1, 0.11 * smoothstep(110.0, 6.0, shore) + 0.03 - lace);
    cloudy = mix(cloudy, mix(vec3(0.13, 0.115, 0.08), vec3(0.35, 0.32, 0.2), smoothstep(0.2, 0.9, fine.b)), 0.8 * flake);
    cloudy = mix(cloudy, vec3(0.8, 0.75, 0.5) * (0.75 + 0.3 * fine.b), foam);
    water.color = mix(water.color, cloudy, dead * 0.94);
    water.gloss *= 1.0 - dead * (0.35 + 0.6 * max(flake, foam));
    water.normal = normalize(mix(water.normal, vec3(0.0, 1.0, 0.0), 0.6 * dead));
    float cover = max(flake, foam);
#if WATER_DETAIL > 2
    vec2 fish = deadFish(p) * dead * step(26.0, bank.shore);
    water.color = mix(water.color, vec3(0.78, 0.8, 0.74) * fish.y, min(1.0, fish.x));
    cover = max(cover, min(1.0, fish.x));
#endif
    if (level <= 0.01) {
        return vec3(0.0);
    }
    // Veils that wander far below, bright where they lie on each other, and at their edges the cold light of what is faster than light.
    float veil = textureLod(uNoise, (p + (broad.rg - 0.5) * 700.0 - uTime * vec2(9.0, 6.0)) / 2300.0, 0.0).r, other = textureLod(uNoise, (p + uTime * vec2(6.0, -8.0)) / 1250.0, 0.0).g;
    float body = smoothstep(0.25, 0.85, veil * 0.6 + other * 0.4 + 0.05 * breath), ridge = 0.7 * smoothstep(0.16, 0.0, abs(veil - 0.5 * other - 0.25));
#if WATER_DETAIL > 1
    float curl = textureLod(uNoise, (p + (fine.rg - 0.5) * 160.0 + uTime * vec2(-5.0, 7.0)) / 620.0, 0.0).r;
    ridge += 0.5 * smoothstep(0.1, 0.0, abs(curl - 0.5 + 0.5 * (veil - 0.5))) * smoothstep(0.3, 0.7, veil);
#endif
    float open = (1.0 - 0.85 * cover) * dead, heat = smoothstep(0.0, 0.75, level) * (0.1 + 0.3 * body + 0.62 * ridge * (0.35 + 0.65 * body));
    float cold = 0.55 * smoothstep(0.35, 0.9, level) * smoothstep(0.1, 0.45, body) * smoothstep(0.8, 0.45, body) * max(0.0, 1.0 - ridge) * open;
    float seam = 4.0 * flake * (1.0 - flake) + 0.8 * foam * smoothstep(70.0, 0.0, shore);
    return max(poisonColor(heat) * heat * open * (1.0 - 0.5 * cold), poisonColor(0.45 + 0.3 * level) * 0.55 * min(1.0, seam) * dead * smoothstep(0.02, 0.6, level))
        + mix(uPoisonLight[3], vec3(0.2, 0.4, 1.0), 0.4) * cold;
}`;
