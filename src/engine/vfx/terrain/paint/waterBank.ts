import { BankTone, STONE_TONES, WATER_TONES } from "./waterTones";
/** World units on land and on the water that the lining can reach. */
export const BANK_REACH = { land: 110, water: 60 };
/**
 * Paints the lining of a bank: stones that lie half in the water, or wet sand with a few of them.
 * Needs WATER_PAINTER in front of it, and uBankTones with the colours of `createBankTones`.
 */
export const BANK_PAINTER = `
const float BANK_LAND = -${BANK_REACH.land}.0;
const float BANK_WATER = ${BANK_REACH.water}.0;
uniform vec3 uBankTones[${STONE_TONES * 4}];
vec3 bankTone(int row, float tone) {
    return uBankTones[row * ${STONE_TONES} + int(clamp(tone, 0.0, ${STONE_TONES - 1}.0))];
}
/**
 * p      point of the ground, world units (x, z)
 * snow   0 .. 1, how much snow lies on the stones
 * cover  0 .. 1, where nothing of what is below may be seen
 * Returns the colour times opacity, and the opacity.
 */
vec4 paintBank(vec2 p, Bank bank, float snow, float cover) {
    const float SIZE = 46.0;
    float shore = bank.shore;
    float lie = textureLod(uNoise, p / 7300.0, 0.0).r;
    float stony = smoothstep(0.32, 0.54, lie) * smoothstep(0.05, 0.3, bank.soft);
    ivec2 corner = ivec2(floor(p / SIZE - 0.5));
    float nearest = -1e9;
    vec4 found = vec4(0.0);
    float edge = 9.0;
    for (int i = 0; i < 4; i++) {
        ivec2 cell = corner + ivec2(i & 1, i >> 1);
        vec4 r = waterRandom(cell, 31);
        vec2 center = (vec2(cell) + 0.5 + (r.yz - 0.5) * 0.5) * SIZE;
        // Two rows of stones, the outer one in the water.
        float place = shore + dot(bank.away, center - p);
        float size = (0.62 + 0.42 * r.w) * smoothstep(-58.0, -34.0, place) * smoothstep(34.0, 10.0, place);
        size *= step(r.x, mix(0.07, 0.97, stony));
        if (size < 0.3) {
            continue;
        }
        vec2 d = waterPixels(p - center);
        d.y += d.x * (r.y - 0.5) * 0.35;
        vec2 e = d / (vec2(6.2, 2.9) * size);
        float way = pow(abs(e.x), 2.4) + pow(abs(e.y), 2.4);
        float front = -dot(center, uView);
        if (way < 1.0 && front > nearest) {
            nearest = front;
            found = vec4(e, r.zw);
        }
        else if (d.y < 0.0 || abs(d.x) > 4.0) {
            edge = min(edge, (sqrt(way) - 1.0) * 3.0 * size);
        }
    }
    float grain = texelFetch(uNoise, ivec2(floor(p / 9.0)) & 255, 0).a;
    if (nearest > -1e8) {
        float tone = 3.0 + found.y * 2.1 - found.x * 0.7 + (grain - 0.5) * 1.3 + (found.w - 0.5) * 1.2;
        tone = found.y < -0.62 ? min(tone, 0.9) : tone;
        int row = found.y > 0.9 - snow * 1.1 - found.x * 0.2 ? ${BankTone.Capped} : found.z > 0.66 + snow ? ${BankTone.Mossy} : ${BankTone.Slate};
        return vec4(bankTone(row, tone), 1.0);
    }
    if (shore > 0.0) {
        // The water is torn white at the stones, and dark in their shade.
        if (edge < 0.4 + 0.5 * waterBreath(p) + lie) {
            return vec4(WATER_FOAM, 1.0);
        }
        return edge < 2.2 ? vec4(0.0, 0.02, 0.08, 0.3) : vec4(0.0);
    }
    float clump = textureLod(uNoise, p / 900.0, 0.0).g;
    float ragged = shore + (clump - 0.5) * 34.0;
    if (stony > 0.5 && ragged > -34.0) {
        return vec4(bankTone(${BankTone.Slate}, ragged > -20.0 ? 0.0 : 1.0), 1.0);
    }
    // The last of every wave runs up the sand and leaves it wet.
    float wash = (9.0 + 9.0 * waterBreath(p)) * bank.soft;
    float pixel = waterPixelSize(bank.away);
    if (shore > -wash) {
        // Its tip is foam, and all of it where it is thin.
        if (wash < 2.2 * pixel || shore < 0.9 * pixel - wash) {
            return vec4(WATER_FOAM, 1.0);
        }
        return vec4(mix(uWaterTones[${WATER_TONES + 9}], bankTone(${BankTone.Wet}, 2.0), 0.35), 1.0);
    }
    if (bank.soft < 0.3) {
        return cover > 0.12 ? vec4(uWaterTones[2], 1.0) : vec4(0.0);
    }
    if (ragged > -40.0 - 26.0 * lie || cover > 0.12) {
        return vec4(bankTone(${BankTone.Wet}, 2.6 - ragged * 0.022 + (clump - 0.5) * 1.6 + step(0.9, grain) - step(grain, 0.06)), 1.0);
    }
    float wet = step(-72.0, ragged) * 0.16 + step(-94.0, ragged) * 0.16;
    return vec4(vec3(0.05, 0.05, 0.07) * wet, wet);
}
`;
