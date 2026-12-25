import type { RockNote } from "../../core/VfxSignals";
import type { SoundTools } from "../SoundTools";
/** What a note is worth: a section of a cliff that is at least so large thunders down, anything smaller only slides. */
const THUNDERS = 0.4;
/** Seconds after a shell has hit rock until its splinters run down. */
const SPILL = [0.12, 0.4] as const;
/** Rock that is hit, cracks, splits, falls and trickles. Whoever shows it tells where and how much of it, see `RockNote`. */
export class RockSound {
    constructor(private readonly tools: SoundTools) { }
    note({ x, y, z, kind, size }: RockNote): void {
        const { voices, ctx: { random } } = this.tools, place = { x, y, z };
        switch (kind) {
            case "hit":
                voices.play("rockTrickle", place, Math.min(1.8, 1 + 0.6 * size), { delay: random.range(...SPILL), pitch: 0.92 });
                break;
            case "crack":
                voices.play("rockCrack", place, 0.7 + 0.5 * size, { pitch: 1.14 - 0.24 * size });
                break;
            case "split":
                voices.play("rockSplit", place, Math.min(1.2, 0.6 + 0.5 * size), { pitch: 1.1 - 0.14 * size });
                break;
            case "fall":
                if (size < THUNDERS) {
                    voices.play("rubbleSlide", place, 0.45 + size, { pitch: 1.12 });
                }
                else {
                    // Its middle, when the blocks reach the ground, is where the picture has it. So it may not run much faster or slower.
                    voices.play("cliffFall", place, Math.min(1.35, 0.7 + 0.35 * size), { pitch: Math.max(0.86, 1.08 - 0.09 * size) });
                }
                break;
            case "thud":
                voices.play("blockLand", place, Math.min(1.3, 0.35 + 0.6 * size), { pitch: 1.18 - 0.2 * size });
                break;
            case "trickle":
                voices.play("rockTrickle", place, 0.6 + 0.6 * Math.min(1, size), { pitch: random.range(0.94, 1.12) });
                break;
            case "grind":
                // The heavier it is the deeper, for a soldier it is a crunch below his boots.
                voices.play("rockTrickle", place, 0.35 + 0.85 * size, { pitch: random.range(1.16, 1.24) - 0.42 * size });
                break;
            case "crush":
                voices.play("rubbleSlide", place, Math.min(1.3, 0.65 + 0.3 * size), { pitch: 1.04 - 0.06 * size });
                break;
        }
    }
}
