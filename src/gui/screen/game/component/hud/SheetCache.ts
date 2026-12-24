import type { ShpFile } from "@/data/ShpFile";
/**
 * Keeps a sprite sheet for as long as it is asked for with the same pictures. The HUD is rebuilt on every change of the
 * window size, and each new sheet would leave its texture behind until the end of the match.
 */
export class SheetCache<T> {
    private sources: readonly ShpFile[] = [];
    private sheet?: T;
    get(sources: readonly ShpFile[], create: () => T): T {
        const isSame = sources.length === this.sources.length && sources.every((source, index) => source === this.sources[index]);
        if (this.sheet === undefined || !isSame) {
            this.sheet = create();
            this.sources = [...sources];
        }
        return this.sheet;
    }
}
