import type { Server } from 'bun';
import { createHash } from 'node:crypto';
import { buildModels } from '../../../scripts/models/build.mjs';
import { seal } from '../../../scripts/models/lib/container.mjs';
import { S } from '../../../scripts/models/lib/kit.mjs';
import type { Model } from '../../../scripts/models/lib/Model.mjs';

/** Names of the models in each pack. With a source it is one of its many packs. */
export type Shelf = Record<string, { from?: string; models: string[] }>;

const sealed = new Map<string, Uint8Array>();
/** A finished pack with boxes in it, the way the tools write it. */
export function sealBoxes(names: readonly string[]): Uint8Array {
    const key = names.join();
    let file = sealed.get(key);
    if (!file) {
        sealed.set(key, (file = seal(drawBoxes(names)) as Uint8Array));
    }
    return file;
}
function drawBoxes(names: readonly string[]) {
    const drawn = names.map((name, i) => [name, { kind: 'vehicle', build: (m: Model) => { m.box(-8, -5, 0, 8 + i, 5, 6, S.cream); } }]);
    return buildModels(Object.fromEntries(drawn));
}
/** Stands in for the server of the game. It knows its packs and counts who asks for what. */
export class PackServer {
    /** Files that were asked for, in this order. */
    readonly asked: string[] = [];
    /** Under which addresses. */
    readonly addresses: string[] = [];
    /** Files that were on their way at the same time. */
    most = 0;
    /** Milliseconds that a file takes. */
    delay = 0;
    readonly missing = new Set<string>();
    private open = 0;
    private readonly files = new Map<string, Uint8Array>();
    /** Content of packs.json. */
    readonly list: string;
    private readonly server: Server;
    constructor(shelf: Shelf) {
        const packs = Object.entries(shelf).map(([name, { from, models }]) => {
            const file = sealBoxes(models);
            this.files.set(name, file);
            return { name, from, models, bytes: file.length, stamp: createHash('sha1').update(file).digest('hex').slice(0, 8) };
        });
        this.list = JSON.stringify({ packs });
        this.server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: (request) => this.answer(new URL(request.url)) });
    }
    get address(): string {
        return this.server.url.href;
    }
    stop(): void {
        this.server.stop(true);
    }
    private async answer({ pathname, search }: URL): Promise<Response> {
        const name = /\/res\/models\/(.+)$/.exec(pathname)?.[1];
        if (name === 'packs.json') {
            return this.missing.has(name) ? new Response(null, { status: 404 }) : new Response(this.list);
        }
        const pack = name?.replace(/\.pack$/, '') ?? '', file = this.files.get(pack);
        this.asked.push(pack);
        this.addresses.push(pathname + search);
        this.most = Math.max(this.most, ++this.open);
        await Bun.sleep(this.delay);
        this.open--;
        // An address without the stamp of its content would show old models after an update.
        return file && search && !this.missing.has(pack) ? new Response(file) : new Response(null, { status: 404 });
    }
}
