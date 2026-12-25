import { viewFrame } from "../core/ViewFrame";
/** Flat pictures of explosions, hits, splashes, muzzle flashes and of ore in front of a miner in the game files. */
const PAINTED = new RegExp(`^(${[
    "WARP(IN|OUT|AWAY)", "CHRONO(FD|TG|AR|SK)", "WCCLOUD\\d", "WCLBOLT\\d", "EXPLOLB",
    "TWLT\\d+", "S_(BANG|BRNL|CLSN|TUMU)\\d+", "EXPLO(SML|MED|LRG)", "XGRY(SML|MED)\\d", "PIFF(PIFF)?", "H2O_EXP\\d", "RING1", "SMKPUFF", "HTRKPUFF",
    "VTEXPLOD", "BRRLEXP\\d", "K?TSTLEXP", "TSTIMPCT", "GTPOWEXP", "DEMTEXP", "CRIVEXP", "APOCEXP", "MININUKE", "NUKEANIM", "NUKETO", "V3TAKOFF",
    "GUNFIRE", "MGUN-[NESW]+", "(VT|GC|AP)MUZZLE", "UCFLASH", "IRONBLST", "IRONFX", "OREGATH",
].join("|")})$`, "i");
/** True if our own fire, smoke and splashes stand for a picture. In the 3D view it would lie on them like a sticker, its sound stays. */
export function isPainted(name: string): boolean {
    return viewFrame.isSolid && PAINTED.test(name);
}
