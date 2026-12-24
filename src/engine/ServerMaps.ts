const LIST_FILE = 'index.json';
/** A server that keeps silent must not hold up the start of the game. */
const MAX_WAIT_MILLIS = 4000;

/** Which maps the server really has, as scripts/maps/index.mjs has written them down. */
export class ServerMaps {
    /** By the name in small letters: the name on the server, and the digest of the map. */
    private readonly files: ReadonlyMap<string, [string, string]>;

    /** @param archives Digests of the archives with the pictures the maps are laid out of, by their names */
    private constructor(digests: Record<string, string>, readonly archives: Readonly<Record<string, string>>) {
        this.files = new Map(Object.entries(digests).map(([name, digest]) => [name.toLowerCase(), [name, digest]]));
    }

    /** Without an answer nobody knows, and the game has to believe its own list of maps. */
    static async load(baseUrl: string | undefined, hasServerPictures: boolean): Promise<ServerMaps | undefined> {
        if (!baseUrl) {
            return undefined;
        }
        try {
            // A list out of the cache may be older than the maps.
            const response = await fetch(baseUrl.replace(/\/?$/, '/') + LIST_FILE, { cache: 'no-cache', signal: AbortSignal.timeout(MAX_WAIT_MILLIS) });
            const { version, pictures, archives, maps } = await response.json();
            if (!response.ok || version !== 1 || !maps || Object.values(maps).some((digest) => typeof digest !== 'string')) {
                throw new Error('Not a list of maps');
            }
            // Maps are laid out of numbered pictures of the ground; with the original files the same numbers mean other ones.
            return new ServerMaps(pictures === 'original' || hasServerPictures ? maps : {}, archives ?? {});
        }
        catch (error) {
            console.warn('[ServerMaps] The server does not tell which maps it has', error);
            return undefined;
        }
    }

    has(fileName: string): boolean {
        return this.files.has(fileName.toLowerCase());
    }

    /** A map that has changed must not come out of the cache: everybody in a match needs the same one. */
    getAddress(fileName: string): string {
        const file = this.files.get(fileName.toLowerCase());
        return file ? `${file[0]}?v=${file[1]}` : fileName;
    }
}
