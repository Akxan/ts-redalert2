/* The loops that cannot be written as array operations: things that feed back into themselves.
 * Everything runs at 48 kHz (the amplifier inside at eight times that) and is called from kernel.py. */
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#define SR 48000.0
#define TAU 6.283185307179586

typedef uint32_t u32;

static inline u32 next32(u32 *s) { u32 x = *s; x ^= x << 13; x ^= x >> 17; x ^= x << 5; return *s = x; }
static inline float uni(u32 *s) { return (float)next32(s) * 2.3283064e-10f; }
static inline float bip(u32 *s) { return uni(s) * 2.f - 1.f; }
static inline float gau(u32 *s) { return (uni(s) + uni(s) + uni(s) + uni(s) - 2.f) * 1.7320508f; }

static inline float tanh_fast(float x) {
    if (x > 4.97f) return 1.f;
    if (x < -4.97f) return -1.f;
    float x2 = x * x;
    return x * (135135.f + x2 * (17325.f + x2 * (378.f + x2))) / (135135.f + x2 * (62370.f + x2 * (3150.f + x2 * 28.f)));
}

/* ------------------------------------------------------------------ biquads */

typedef struct { float b0, b1, b2, a1, a2, z1, z2; } Biquad;

static inline float biquad(Biquad *q, float x) {
    float y = q->b0 * x + q->z1;
    q->z1 = q->b1 * x - q->a1 * y + q->z2;
    q->z2 = q->b2 * x - q->a2 * y;
    return y;
}

static void set(Biquad *q, double b0, double b1, double b2, double a0, double a1, double a2) {
    q->b0 = b0 / a0; q->b1 = b1 / a0; q->b2 = b2 / a0; q->a1 = a1 / a0; q->a2 = a2 / a0;
    q->z1 = q->z2 = 0;
}

static void set_peak(Biquad *q, double f, double db, double Q, double sr) {
    double A = pow(10, db / 40), w = TAU * f / sr, al = sin(w) / (2 * Q), c = cos(w);
    set(q, 1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A);
}

static void set_high_pass(Biquad *q, double f, double Q, double sr) {
    double w = TAU * f / sr, al = sin(w) / (2 * Q), c = cos(w);
    set(q, (1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al);
}

static void set_low_shelf(Biquad *q, double f, double db, double sr) {
    double A = pow(10, db / 40), w = TAU * f / sr, c = cos(w), al = sin(w) / 2 * sqrt(2.0), k = 2 * sqrt(A) * al;
    set(q, A * ((A + 1) - (A - 1) * c + k), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - k),
        (A + 1) + (A - 1) * c + k, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - k);
}

static void set_high_shelf(Biquad *q, double f, double db, double sr) {
    double A = pow(10, db / 40), w = TAU * f / sr, c = cos(w), al = sin(w) / 2 * sqrt(2.0), k = 2 * sqrt(A) * al;
    set(q, A * ((A + 1) + (A - 1) * c + k), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - k),
        (A + 1) - (A - 1) * c + k, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - k);
}

/* ------------------------------------------------------------------ things that are struck */

/* Sum of dying tones. rise: seconds until a tone has built up (cymbals pass energy upwards).
 * bend: factor on all frequencies, one value per 16 samples, or NULL (a drum head is sharper while it swings wide). */
void modes(float *out, long n, int count, const float *freq, const float *t60, const float *amp, const float *phase,
           const float *rise, const float *bend) {
    enum { L = 8, B = 16 };
    for (int m = 0; m < count; m += L) {
        float x[L] = {0}, y[L] = {0}, c[L] = {0}, s[L] = {0}, r[L] = {0}, u[L] = {0}, k[L] = {0};
        int lanes = count - m < L ? count - m : L;
        double longest = 0;
        for (int i = 0; i < lanes; i++) {
            x[i] = amp[m + i] * cosf(phase[m + i]);
            y[i] = amp[m + i] * sinf(phase[m + i]);
            r[i] = (float)exp(-6.9078 / (t60[m + i] * SR));
            c[i] = r[i] * (float)cos(TAU * freq[m + i] / SR);
            s[i] = r[i] * (float)sin(TAU * freq[m + i] / SR);
            u[i] = rise[m + i] > 0 ? 1.f : 0.f;
            k[i] = rise[m + i] > 0 ? (float)exp(-1.0 / (rise[m + i] * SR)) : 0.f;
            if (t60[m + i] > longest) longest = t60[m + i];
        }
        long end = (long)(longest * SR * 1.6);
        if (end > n) end = n;
        for (long at = 0; at < end; at += B) {
            if (bend) {
                for (int i = 0; i < lanes; i++) {
                    float w = (float)(TAU / SR) * freq[m + i] * bend[at / B];
                    c[i] = r[i] * cosf(w);
                    s[i] = r[i] * sinf(w);
                }
            }
            long stop = at + B < end ? at + B : end;
            for (long j = at; j < stop; j++) {
                float sum = 0;
                for (int i = 0; i < L; i++) {
                    float nx = c[i] * x[i] - s[i] * y[i];
                    y[i] = s[i] * x[i] + c[i] * y[i];
                    x[i] = nx;
                    u[i] *= k[i];
                    sum += y[i] * (1.f - u[i]);
                }
                out[j] += sum;
            }
        }
    }
}

/* Snare wires: small springs that lie on the moving head with a little pressure, are thrown off and come back. Each contact is one tick.
 * pull: the pressure, stretched: how fast a wire swings by itself in Hz. */
void wires(const float *head, float *out, long n, int count, float pull, float stretched, float bounce, u32 seed) {
    for (int w = 0; w < count; w++) {
        float x = 0, v = 0, own = pull * (0.6f + 0.8f * uni(&seed)), loss = bounce * (0.7f + 0.6f * uni(&seed)), last = head[0];
        float turn = (float)(TAU / SR) * stretched * (0.6f + 0.9f * uni(&seed)), spring = turn * turn;
        float side = uni(&seed) < 0.5f ? -1.f : 1.f;
        for (long i = 1; i < n; i++) {
            float speed = head[i] - last;
            last = head[i];
            v -= own + spring * x;
            x += v;
            if (x < head[i]) {
                x = head[i];
                float hit = speed - v;
                if (hit > 0) {
                    v = speed + loss * hit;
                    out[i] += side * hit;
                }
            }
        }
    }
}

/* ------------------------------------------------------------------ plucked strings */

enum { AT, KIND, FREQ, FROM, SLIDE, VEL, PICK, WIDTH, LOSS, POLE, DISP, TAKEN, SCRATCH, CONTACT, SHARP, SHARP_TAU,
       VIB, VIB_RATE, VIB_WAIT, FIELDS };
enum { PICKED, DAMPED, PITCH };
enum { RING = 8192, SECTIONS = 6 };

static inline float smooth(float t) { return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); }

/* One string: a wave that runs round, loses its highs, is stiff (the overtones lie sharp) and swings in two directions
 * that are a trace out of tune. The pick pushes a corner into it; two coils listen near the bridge. The places of pick and
 * coils are given as the samples a wave needs from there to the bridge and back: the same for every fret. */
void string_render(const double *events, int count, float *out, long n, int coil1, int coil2, float split, u32 seed) {
    float *ring[2] = { calloc(RING, sizeof(float)), calloc(RING, sizeof(float)) };
    float low[2] = {0}, ap[2][SECTIONS + 1] = {{0}};
    float scratch_low = 0, scratch_high = 0;
    double freq = 100, target = 100, from = 100, slide = 1, at = -1e9, vib = 0, vib_rate = 0, vib_wait = 0, sharp = 0, sharp_tau = 1;
    double loss = 0.9, pole = 0.2, disp = 0, taken = 0, contact = 0, vel = 0, pick = 50, width = 20, scratch = 0, vib_phase = 0;
    int e = 0, alive = 0;
    float length[2] = {400, 400}, step[2] = {0, 0};
    long quiet = 0;
    for (long i = 0; i < n; i++) {
        while (e < count && i >= (long)events[e * FIELDS + AT]) {
            const double *v = events + e * FIELDS;
            int kind = (int)v[KIND];
            if (kind != DAMPED) {
                from = v[FROM] > 0 ? v[FROM] : v[FREQ];
                target = v[FREQ];
                slide = v[SLIDE] > 1 ? v[SLIDE] : 1;
                vib = v[VIB]; vib_rate = v[VIB_RATE]; vib_wait = v[VIB_WAIT];
                disp = v[DISP];
                sharp = v[SHARP]; sharp_tau = v[SHARP_TAU] > 1 ? v[SHARP_TAU] : 1;
                at = v[AT];
                if (kind == PICKED) { vel = v[VEL]; pick = v[PICK]; width = v[WIDTH]; scratch = v[SCRATCH]; contact = v[CONTACT]; }
                else { vel = 0; scratch = v[SCRATCH]; contact = 0; }
            }
            loss = v[LOSS]; pole = v[POLE]; taken = v[TAKEN];
            alive = 1; quiet = 0;
            e++;
        }
        if (!alive) continue;
        double age = i - at;
        if ((i & 15) == 0) {
            double part = age / slide;
            part = part < 0 ? 0 : part > 1 ? 1 : part * part * (3 - 2 * part);
            freq = from * pow(target / from, part) * (1 + sharp * exp(-age / sharp_tau));
            if (vib > 0 && age > vib_wait) {
                double grown = (age - vib_wait) / 9000;
                vib_phase += vib_rate * 16;
                freq *= 1 + vib * (grown > 1 ? 1 : grown) * sin(vib_phase);
            } else vib_phase = 0;
            for (int p = 0; p < 2; p++) {
                float want = (float)(SR / (freq * (p ? 1 + split : 1)) - taken);
                if (want > RING - 8) want = RING - 8;
                if (want < 6) want = 6;
                step[p] = (want - length[p]) / 16;
            }
        }
        float push = 0;
        double period = SR / freq;
        if (vel > 0 && age < contact + period) {
            float t = (float)(age - contact);
            push = (float)vel * (smooth(t / (float)width) - smooth((t - (float)pick) / (float)width));
        }
        if (scratch > 0 && age < 1400) {
            float env = age < contact ? (float)(0.4 + 0.6 * age / (contact + 1)) : expf(-(float)(age - contact) / 160.f);
            float white = bip(&seed) * (float)scratch * env;
            scratch_low += 0.5f * (white - scratch_low);
            scratch_high += 0.17f * (scratch_low - scratch_high);
            push += scratch_low - scratch_high;
        }
        float block = age < contact && age >= 0 ? 0.55f : 1.f;
        float sum = 0;
        for (int p = 0; p < 2; p++) {
            length[p] += step[p];
            float d = length[p];
            int whole = (int)d;
            float f = d - whole;
            const float *r = ring[p];
            long w = i + RING * 4L;
            float a = r[(w - whole + 1) & (RING - 1)], b = r[(w - whole) & (RING - 1)], c = r[(w - whole - 1) & (RING - 1)],
                  g = r[(w - whole - 2) & (RING - 1)];
            float y = a * (-f * (f - 1) * (f - 2) / 6) + b * ((f + 1) * (f - 1) * (f - 2) / 2) - c * ((f + 1) * f * (f - 2) / 2)
                    + g * ((f + 1) * f * (f - 1) / 6);
            low[p] += (1.f - (float)pole) * (y - low[p]);
            y = low[p] * (float)(p ? loss * loss : loss) * block;
            for (int k = 0; k < SECTIONS; k++) {
                float z = (float)disp * (y - ap[p][k + 1]) + ap[p][k];
                ap[p][k] = y;
                y = z;
            }
            ap[p][SECTIONS] = y;
            y += push * (p ? 0.4f : 0.9f);
            ring[p][w & (RING - 1)] = y;
            float echo = ring[p][(w - coil1) & (RING - 1)] + ring[p][(w - coil2) & (RING - 1)];
            sum += (y - 0.5f * echo) * (p ? 0.5f : 1.f);
        }
        out[i] += sum;
        if (fabsf(sum) < 1e-6f) { if (++quiet > RING) { alive = 0; } } else quiet = 0;
    }
    free(ring[0]);
    free(ring[1]);
}

/* ------------------------------------------------------------------ guitar amplifier */

enum { OVER = 8, UP_TAPS = 16, DOWN_TAPS = 128 };

static double kaiser_i0(double x) {
    double sum = 1, term = 1;
    for (int k = 1; k < 30; k++) { term *= (x / 2 / k) * (x / 2 / k); sum += term; }
    return sum;
}

static void low_pass_taps(float *h, int count, double cut, double beta) {
    double total = 0;
    for (int i = 0; i < count; i++) {
        double t = i - (count - 1) / 2.0, r = 2.0 * i / (count - 1) - 1;
        double s = fabs(t) < 1e-9 ? 2 * cut : sin(TAU * cut * t) / (M_PI * t);
        h[i] = s * kaiser_i0(beta * sqrt(1 - r * r)) / kaiser_i0(beta);
        total += h[i];
    }
    for (int i = 0; i < count; i++) h[i] /= total;
}

/* A valve: rounds off softly on one side, cuts off harder on the other. */
static inline float valve(float x) {
    return x > 0 ? x / sqrtf(1.f + x * x) : 0.82f * tanh_fast(x * 1.2195f);
}

enum { A_TIGHT, A_PEDAL_GAIN, A_PEDAL_CLEAN, A_PEDAL_LEVEL, A_PEDAL_TONE, A_LOW_HZ, A_LOW_DB, A_MID_HZ, A_MID_DB, A_MID_Q, A_HIGH_HZ, A_HIGH_DB,
       A_DRIVE, A_SAG, A_THUMP_HZ, A_THUMP_DB, A_BITE_HZ, A_BITE_DB, A_STAGES, A_FIRST };  /* then per stage: gain, high pass, low pass, bias */

void amplifier(const float *in, float *out, long n, const double *p) {
    const double sr = SR * OVER;
    float up[UP_TAPS * OVER], down[DOWN_TAPS], past[UP_TAPS * 2] = {0}, *hot = calloc(DOWN_TAPS * 2, sizeof(float));
    low_pass_taps(up, UP_TAPS * OVER, 15000 / sr, 8);
    low_pass_taps(down, DOWN_TAPS, 17500 / sr, 8);
    Biquad tight, tight2, bass, mid, treble, thump, bite;
    set_high_pass(&tight, p[A_TIGHT], 0.8, sr);
    set_high_pass(&tight2, p[A_TIGHT] * 0.5, 0.7, sr);
    set_low_shelf(&bass, p[A_LOW_HZ], p[A_LOW_DB], sr);
    set_peak(&mid, p[A_MID_HZ], p[A_MID_DB], p[A_MID_Q], sr);
    set_high_shelf(&treble, p[A_HIGH_HZ], p[A_HIGH_DB], sr);
    set_peak(&thump, p[A_THUMP_HZ], p[A_THUMP_DB], 1.1, sr);
    set_high_shelf(&bite, p[A_BITE_HZ], p[A_BITE_DB], sr);
    int stages = (int)p[A_STAGES];
    float gain[6], hp[6], lp[6], bias[6], hp_z[6] = {0}, lp_z[6] = {0}, charge[6] = {0};
    for (int k = 0; k < stages; k++) {
        const double *s = p + A_FIRST + 4 * k;
        gain[k] = s[0];
        hp[k] = 1 - exp(-TAU * s[1] / sr);
        lp[k] = 1 - exp(-TAU * s[2] / sr);
        bias[k] = s[3];
    }
    float pedal_low = 0, pedal_out = 0, k_low = 1 - exp(-TAU * 720 / sr), k_tone = 1 - exp(-TAU * p[A_PEDAL_TONE] / sr);
    float pedal_gain = p[A_PEDAL_GAIN], clean = p[A_PEDAL_CLEAN], level = p[A_PEDAL_LEVEL], drive = p[A_DRIVE], sag = p[A_SAG];
    float load = 0, charge_in = 1 - exp(-1 / (0.004 * sr)), charge_out = 1 - exp(-1 / (0.09 * sr)), dc = 0, k_dc = 1 - exp(-TAU * 12 / sr);
    float load_in = 1 - exp(-1 / (0.012 * sr)), load_out = 1 - exp(-1 / (0.11 * sr));
    int pos = 0, hot_pos = 0;
    u32 seed = 77;
    for (long i = 0; i < n; i++) {
        past[pos] = past[pos + UP_TAPS] = in[i] + 2e-6f * bip(&seed);
        pos = (pos + 1) % UP_TAPS;
        const float *line = past + pos;
        for (int o = 0; o < OVER; o++) {
            float x = 0;
            for (int t = 0; t < UP_TAPS; t++) x += line[UP_TAPS - 1 - t] * up[t * OVER + o];
            x *= OVER;
            x = biquad(&tight2, biquad(&tight, x));
            pedal_low += k_low * (x - pedal_low);
            float boosted = tanh_fast((x - pedal_low) * pedal_gain);
            pedal_out += k_tone * (clean * x + boosted - pedal_out);
            x = pedal_out * level;
            for (int k = 0; k < stages; k++) {
                hp_z[k] += hp[k] * (x - hp_z[k]);
                x = (x - hp_z[k]) * gain[k];
                /* A grid that is driven positive draws current and shifts its own working point for a while. */
                float over = fminf(0.8f, 0.35f * fmaxf(0, x - charge[k] - 0.7f));
                charge[k] += (over > charge[k] ? charge_in : charge_out) * (over - charge[k]);
                x = valve(x - charge[k] + bias[k]) - valve(bias[k]);
                lp_z[k] += lp[k] * (x - lp_z[k]);
                x = lp_z[k];
            }
            x = biquad(&treble, biquad(&mid, biquad(&bass, x)));
            float strain = fabsf(x) * drive;
            load += (strain > load ? load_in : load_out) * (strain - load);
            float supply = 1.f / (1.f + sag * load);
            x = tanh_fast(x * drive / supply) * supply;
            dc += k_dc * (x - dc);
            x = biquad(&bite, biquad(&thump, x - dc));
            hot[hot_pos] = hot[hot_pos + DOWN_TAPS] = x;
            hot_pos = (hot_pos + 1) % DOWN_TAPS;
        }
        const float *h = hot + hot_pos;
        float y = 0;
        for (int t = 0; t < DOWN_TAPS; t++) y += h[t] * down[t];
        out[i] = y;
    }
    free(hot);
}

/* ------------------------------------------------------------------ voices, bows, horns, oscillators.
 * Curves come with one value per `hop` samples and are joined by straight lines. */

typedef struct { float now, step; } Line;
static inline void line_to(Line *l, const float *curve, long frame, long frames, int hop) {
    l->now = curve[frame];
    l->step = ((frame + 1 < frames ? curve[frame + 1] : curve[frame]) - curve[frame]) / hop;
}

/* One singer. shape: per frame five resonances of the mouth and their widths (f1..f5, b1..b5); above them four more that stay. */
void singer(float *out, long frames, int hop, const float *f0, const float *amp, const float *breath, const float *tilt,
            const float *shape, const float *upper, float open, float rough, u32 seed) {
    enum { MOVING = 5, ALL = 9 };
    float y1[ALL] = {0}, y2[ALL] = {0}, a[ALL], b[ALL], c[ALL], soft = 0, wind = 0, hiss = 0, wobble = 1, shimmer = 1, edge = 0;
    for (int i = MOVING; i < ALL; i++) {
        float r = expf(-(float)M_PI * (260 + 60 * (i - MOVING)) / (float)SR);
        c[i] = -r * r;
        b[i] = 2 * r * cosf((float)(TAU / SR) * upper[i - MOVING]);
        a[i] = 1 - b[i] - c[i];
    }
    double phase = uni(&seed);
    for (long k = 0; k < frames; k++) {
        if (amp[k] < 1e-5f && (k + 1 >= frames || amp[k + 1] < 1e-5f) && fabsf(y1[ALL - 1]) < 1e-6f) continue;
        Line f, g;
        line_to(&f, f0, k, frames, hop);
        line_to(&g, amp, k, frames, hop);
        const float *s = shape + 10 * k;
        for (int i = 0; i < MOVING; i++) {
            float r = expf(-(float)M_PI * s[MOVING + i] / (float)SR);
            c[i] = -r * r;
            b[i] = 2 * r * cosf((float)(TAU / SR) * s[i]);
            a[i] = 1 - b[i] - c[i];
        }
        float dull = 1 - expf(-(float)(TAU / SR) * tilt[k]);
        for (int j = 0; j < hop; j++) {
            f.now += f.step;
            g.now += g.step;
            phase += f.now * wobble / SR;
            if (phase >= 1) {
                phase -= 1;
                wobble = 1 + rough * 0.006f * gau(&seed);
                shimmer = 1 + rough * 0.05f * gau(&seed);
            }
            float u = (float)phase / open, x = 0, gap = 0.25f;
            if (u < 1) {
                x = u * (2 - 3 * u) * shimmer;
                gap = 0.25f + 0.75f * u * (1 - u) * 4;
            }
            float white = bip(&seed);
            wind += 0.08f * (white - wind);
            soft += dull * (x - soft);
            x = (soft + breath[k] * gap * (white - wind)) * g.now;
            for (int i = 0; i < ALL; i++) {
                float y = a[i] * x + b[i] * y1[i] + c[i] * y2[i];
                y2[i] = y1[i];
                y1[i] = y;
                x = y;
            }
            edge += 0.008f * (x - edge);
            hiss += 0.35f * (white - hiss);
            out[k * hop + j] += x - edge + 0.035f * breath[k] * gap * (hiss - 0.6f * wind) * g.now;
        }
    }
}

static inline float blep(float t, float dt) {
    if (t < dt) { t /= dt; return t + t - t * t - 1; }
    if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
    return 0;
}

/* One bowed string: the bow holds and lets go once per cycle, never quite evenly, and hisses while it slips.
 * body: `peaks` triples of frequency, dB, Q. */
void bowed(float *out, long frames, int hop, const float *f0, const float *amp, const float *bright, const float *noise,
           const float *body, int peaks, float rough, u32 seed) {
    Biquad box[8], base;
    for (int i = 0; i < peaks; i++) set_peak(&box[i], body[3 * i], body[3 * i + 1], body[3 * i + 2], SR);
    set_high_pass(&base, body[3 * peaks], 0.8, SR);
    double phase = uni(&seed);
    float wobble = 1, one = 0, two = 0, hiss = 0, hiss2 = 0;
    for (long k = 0; k < frames; k++) {
        if (amp[k] < 1e-5f && (k + 1 >= frames || amp[k + 1] < 1e-5f) && fabsf(two) < 1e-6f) continue;
        Line f, g;
        line_to(&f, f0, k, frames, hop);
        line_to(&g, amp, k, frames, hop);
        float cut = 1 - expf(-(float)(TAU / SR) * bright[k]);
        for (int j = 0; j < hop; j++) {
            f.now += f.step;
            g.now += g.step;
            float dt = f.now * wobble / (float)SR;
            phase += dt;
            if (phase >= 1) { phase -= 1; wobble = 1 + rough * 0.004f * gau(&seed); }
            float t = (float)phase, saw = 2 * t - 1 - blep(t, dt);
            float slip = t < 0.18f ? 1.f : 0.35f;
            float white = bip(&seed);
            hiss += 0.45f * (white - hiss);
            hiss2 += 0.12f * (hiss - hiss2);
            float x = (saw + noise[k] * slip * (hiss - hiss2) * 3) * g.now;
            one += cut * (x - one);
            two += cut * (one - two);
            x = biquad(&base, 0.35f * one + 0.65f * two);
            for (int i = 0; i < peaks; i++) x = biquad(&box[i], x);
            out[k * hop + j] += x;
        }
    }
}

/* One horn. The spectrum of brass falls evenly in dB per Hz, less steeply the louder it is blown: slope, dB per kHz (below 0). */
void horn(float *out, long frames, int hop, const float *f0, const float *amp, const float *slope, const float *noise,
          const float *tube, int peaks, float rough, u32 seed) {
    Biquad box[8], bell;
    for (int i = 0; i < peaks; i++) set_peak(&box[i], tube[3 * i], tube[3 * i + 1], tube[3 * i + 2], SR);
    set_high_pass(&bell, tube[3 * peaks], 0.6, SR);
    double phase = uni(&seed) * TAU;
    float wobble = 1, buzz = 1, wind = 0, rest = 0;
    for (long k = 0; k < frames; k++) {
        if (amp[k] < 1e-5f && (k + 1 >= frames || amp[k + 1] < 1e-5f) && fabsf(rest) < 1e-6f) continue;
        Line f, g;
        line_to(&f, f0, k, frames, hop);
        line_to(&g, amp, k, frames, hop);
        float a = powf(10.f, slope[k] * f0[k] * 5e-5f);
        if (a > 0.97f) a = 0.97f;
        float even = sqrtf(1 - a * a);
        for (int j = 0; j < hop; j++) {
            f.now += f.step;
            g.now += g.step;
            phase += TAU / SR * f.now * wobble;
            if (phase >= TAU) {
                phase -= TAU;
                wobble = 1 + rough * 0.004f * gau(&seed);
                buzz = 1 + rough * 0.07f * gau(&seed);
            }
            float s = sinf((float)phase), c = cosf((float)phase);
            float x = even * s / (1 - 2 * a * c + a * a) * buzz;
            float white = bip(&seed);
            wind += 0.2f * (white - wind);
            x = (x + noise[k] * wind * (1 + c)) * g.now;
            x = biquad(&bell, x);
            for (int i = 0; i < peaks; i++) x = biquad(&box[i], x);
            rest = x;
            out[k * hop + j] += x;
        }
    }
}

/* An oscillator as in an old synthesiser. pulse: 0 saw, else width of a pulse (0.5 square). drift: how unsteady. */
void oscillator(float *out, long frames, int hop, const float *f0, const float *amp, float pulse, float drift, u32 seed) {
    double phase = uni(&seed);
    float lazy = 0;
    for (long k = 0; k < frames; k++) {
        lazy += 0.01f * (gau(&seed) * 14 - lazy);
        Line f, g;
        line_to(&f, f0, k, frames, hop);
        line_to(&g, amp, k, frames, hop);
        for (int j = 0; j < hop; j++) {
            f.now += f.step;
            g.now += g.step;
            float dt = f.now * (1 + drift * 0.001f * lazy) / (float)SR;
            phase += dt;
            if (phase >= 1) phase -= 1;
            float t = (float)phase, x = 2 * t - 1 - blep(t, dt);
            if (pulse > 0) {
                float t2 = t + pulse;
                if (t2 >= 1) t2 -= 1;
                x -= 2 * t2 - 1 - blep(t2, dt);
            }
            out[k * hop + j] += x * g.now;
        }
    }
}

/* Four-pole ladder with bent transistors, twice oversampled. res: 0 to 1 (whistles near 1). */
void ladder(float *x, long frames, int hop, const float *cut, const float *res, float drive) {
    float s[4] = {0}, last = 0;
    for (long k = 0; k < frames; k++) {
        float fc = cut[k] < 20 ? 20 : cut[k] > 19000 ? 19000 : cut[k];
        float g = tanf((float)M_PI * fc / (float)(SR * 2)), G = g / (1 + g), r = 4 * res[k];
        for (int j = 0; j < hop; j++) {
            float in = x[k * hop + j] * drive, y = 0;
            for (int o = 0; o < 2; o++) {
                float u = o ? in : 0.5f * (in + last);
                float S = (G * G * G * s[0] + G * G * s[1] + G * s[2] + s[3]) / (1 + g);
                float e = tanh_fast((u * (1 + 0.6f * r) - r * S) / (1 + r * G * G * G * G));
                for (int i = 0; i < 4; i++) {
                    float v = (e - s[i]) * G;
                    e = v + s[i];
                    s[i] = e + v;
                }
                y = e;
            }
            last = in;
            x[k * hop + j] = y / drive;
        }
    }
}

/* Filter with moving frequency. kind: 0 low, 1 band, 2 high. */
void sweep(float *x, long frames, int hop, const float *cut, const float *q, int kind) {
    float a = 0, b = 0;
    for (long k = 0; k < frames; k++) {
        float fc = cut[k] < 15 ? 15 : cut[k] > 21000 ? 21000 : cut[k];
        float g = tanf((float)M_PI * fc / (float)SR), r = 1 / q[k], h = 1 / (1 + r * g + g * g);
        for (int j = 0; j < hop; j++) {
            float in = x[k * hop + j], high = (in - (r + g) * a - b) * h, band = g * high + a, low = g * band + b;
            a = g * high + band;
            b = g * band + low;
            x[k * hop + j] = kind == 0 ? low : kind == 1 ? band * r : high;
        }
    }
}

/* ------------------------------------------------------------------ levels */

/* Gain curve of a compressor for the level in `key` (already the larger of both sides). */
void squeeze(const float *key, float *gain, long n, float limit_db, float ratio, float knee, float attack, float release) {
    float up = 1 - expf(-1 / (attack * (float)SR)), down = 1 - expf(-1 / (release * (float)SR)), slow = 1 - expf(-1 / (release * 6 * (float)SR));
    float now = 0, lazy = 0;
    for (long i = 0; i < n; i++) {
        float db = 8.6858896f * logf(key[i] + 1e-7f) - limit_db, want = 0;
        if (db > knee) want = db * (1 - 1 / ratio);
        else if (db > -knee) want = (1 - 1 / ratio) * (db + knee) * (db + knee) / (4 * knee);
        lazy += slow * (want - lazy);
        now += (want > now ? up : down) * (want - now);
        float cut = now > lazy ? now : 0.5f * (now + lazy);
        gain[i] = expf(-0.11512925f * cut);
    }
}

/* Smooth way back for a limiter: falls at once, recovers slowly. */
void recover(float *gain, long n, float release) {
    float k = 1 - expf(-1 / (release * (float)SR)), now = 1;
    for (long i = 0; i < n; i++) {
        now = gain[i] < now ? gain[i] : now + k * (gain[i] - now);
        gain[i] = now;
    }
}

/* Reads a sound at changing speed: rate = 1 as it is. */
void vari(const float *in, long length, float *out, long n, const float *rate, int hop) {
    double at = 0;
    for (long i = 0; i < n; i++) {
        long w = (long)at;
        if (w + 2 >= length) break;
        float f = (float)(at - w), a = w > 0 ? in[w - 1] : 0, b = in[w], c = in[w + 1], d = in[w + 2];
        out[i] = b + 0.5f * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
        at += rate[i / hop];
    }
}
