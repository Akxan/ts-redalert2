import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { pipeline } from 'node:stream';
import { compress, COPY_SUFFIXES, type Encoding, isWorthCompressing } from './compression';
import type { DownloadPacer } from './DownloadPacer';

const TYPES: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.map': 'application/json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.ini': 'text/plain; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.ttf': 'font/ttf',
    '.wasm': 'application/wasm',
    '.webm': 'video/webm',
    '.mp4': 'video/mp4',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
};
/** Bigger files should come compressed from the build; doing it here would block a small server for too long. */
const MAX_COMPRESS_BYTES = 16 * 1024 * 1024;
const BROTLI_QUALITY = 9;

/** Archives of the original game. Everybody brings his own; this server must not pass them on, whoever put them here. */
const ORIGINAL_ARCHIVE = /\.(mix|mmx|yro|bag|bik)$/i;
const OWN_ARCHIVE = /[\\/]ra2cd\.mix$/;

/** The page needs both for SharedArrayBuffer, which the video and archive tools use. */
const COMMON_HEADERS = {
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
};

interface Variant {
    size: number;
    path?: string;
    bytes?: Uint8Array;
}

interface Entry extends Variant {
    type: string;
    etag: string;
    cacheControl: string;
    encoded: Partial<Record<Encoding, Variant>>;
}

/**
 * Hands out the files of the built game. The folder is listed once at the start and only listed files are
 * served, so no request can reach anything outside of it.
 */
export class StaticFiles {
    private constructor(private readonly entries: Map<string, Entry>, readonly refusedCount: number, private readonly pacer: DownloadPacer) { }

    static async scan(root: string, pacer: DownloadPacer): Promise<StaticFiles> {
        const found = (await listFiles(root)).filter((path) => !relative(root, path).split(sep).some((part) => part.startsWith('.')));
        const paths = found.filter((path) => !ORIGINAL_ARCHIVE.test(path) || OWN_ARCHIVE.test(path));
        const known = new Set(paths);
        const entries = new Map<string, Entry>();
        for (const path of paths) {
            const isVariant = Object.values(COPY_SUFFIXES).some((suffix) => path.endsWith(suffix) && known.has(path.slice(0, -suffix.length)));
            if (!isVariant) {
                entries.set('/' + relative(root, path).split(sep).join('/'), await describe(path, known));
            }
        }
        return new StaticFiles(entries, found.length - paths.length, pacer);
    }

    get fileCount(): number {
        return this.entries.size;
    }

    /** Compresses in the background what has no compressed copy; until then files go out as they are. */
    async compress(): Promise<void> {
        for (const entry of this.entries.values()) {
            if (entry.size > MAX_COMPRESS_BYTES || !isWorthCompressing(entry.path!, entry.size) || Object.keys(entry.encoded).length) {
                continue;
            }
            for (const [encoding, bytes] of Object.entries(await compress(await readFile(entry.path!), BROTLI_QUALITY))) {
                entry.encoded[encoding as Encoding] = { size: bytes.length, bytes };
            }
        }
    }

    handle(request: IncomingMessage, response: ServerResponse): void {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
            this.fail(response, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
            return;
        }
        const entry = this.entries.get(toPath(request.url ?? '/') ?? '');
        if (!entry) {
            this.fail(response, 404, 'Not found');
            return;
        }
        const headers: Record<string, string | number> = {
            ...COMMON_HEADERS, 'Content-Type': entry.type, 'Cache-Control': entry.cacheControl, ETag: entry.etag, Vary: 'Accept-Encoding',
        };
        if (request.headers['if-none-match']?.split(',').some((tag) => tag.trim().replace(/^W\//, '') === entry.etag)) {
            response.writeHead(304, headers).end();
            return;
        }
        const range = parseRange(request.headers.range, request.headers['if-range'], entry);
        if (range === 'unsatisfiable') {
            this.fail(response, 416, 'Range not satisfiable', { 'Content-Range': `bytes */${entry.size}` });
            return;
        }
        if (range) {
            headers['Content-Range'] = `bytes ${range.start}-${range.end}/${entry.size}`;
            this.send(request, response, 206, headers, entry, range);
            return;
        }
        headers['Accept-Ranges'] = 'bytes';
        const encoding = chooseEncoding(request.headers['accept-encoding'], entry);
        if (encoding) {
            headers['Content-Encoding'] = encoding;
        }
        this.send(request, response, 200, headers, encoding ? entry.encoded[encoding]! : entry);
    }

    private send(
        request: IncomingMessage, response: ServerResponse, status: number, headers: Record<string, string | number>,
        variant: Variant, range?: Range,
    ): void {
        headers['Content-Length'] = range ? range.end - range.start + 1 : variant.size;
        response.writeHead(status, headers);
        if (request.method === 'HEAD') {
            response.end();
            return;
        }
        const chunks = variant.bytes ? [variant.bytes] : createReadStream(variant.path!, range);
        // Closes the file when the visitor goes away, and the line when the file cannot be read.
        pipeline(chunks, (source) => this.pacer.pace(source), response, () => { });
    }

    private fail(response: ServerResponse, status: number, text: string, headers: Record<string, string> = {}): void {
        response.writeHead(status, {
            ...COMMON_HEADERS, ...headers, 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': Buffer.byteLength(text),
        });
        response.end(text);
    }
}

async function listFiles(folder: string): Promise<string[]> {
    const lists = await Promise.all((await readdir(folder, { withFileTypes: true })).map(async (item) => {
        const path = join(folder, item.name);
        return item.isDirectory() ? listFiles(path) : item.isFile() ? [path] : [];
    }));
    return lists.flat();
}

async function describe(path: string, known: ReadonlySet<string>): Promise<Entry> {
    const { size, mtimeMs } = await stat(path);
    const encoded: Entry['encoded'] = {};
    for (const encoding of Object.keys(COPY_SUFFIXES) as Encoding[]) {
        const copyPath = path + COPY_SUFFIXES[encoding];
        const copy = known.has(copyPath) ? await stat(copyPath) : undefined;
        // An older copy is out of date: somebody has changed the file on the server.
        if (copy && copy.mtimeMs >= mtimeMs) {
            encoded[encoding] = { size: copy.size, path: copyPath };
        }
    }
    return {
        path,
        size,
        type: TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
        etag: `"${await digestFile(path)}"`,
        cacheControl: hasContentHash(path) ? 'public, max-age=31536000, immutable' : 'no-cache',
        encoded,
    };
}

async function digestFile(path: string): Promise<string> {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(path)) {
        hash.update(chunk);
    }
    return hash.digest('hex').slice(0, 20);
}

/** Vite puts a hash of the content into the names of all files in assets; such a file never changes. */
function hasContentHash(path: string): boolean {
    return /[\\/]assets[\\/].*-[\w-]{8,}\.\w+$/.test(path);
}

function toPath(url: string): string | undefined {
    const [path] = url.split(/[?#]/, 1);
    try {
        const decoded = decodeURIComponent(path);
        return decoded.endsWith('/') ? `${decoded}index.html` : decoded;
    }
    catch {
        return undefined;
    }
}

function chooseEncoding(accepted: string | string[] | undefined, entry: Entry): Encoding | undefined {
    const allowed = new Set(String(accepted ?? '').split(',')
        .map((item) => item.trim().split(/\s*;\s*/))
        .filter(([, quality]) => quality === undefined || Number(quality.replace(/^q=/, '')) > 0)
        .map(([name]) => name.toLowerCase()));
    return (Object.keys(COPY_SUFFIXES) as Encoding[]).find((encoding) => allowed.has(encoding) && entry.encoded[encoding]);
}

interface Range {
    start: number;
    end: number;
}

/** One range is enough for videos and big archives; anything unusual gets the whole file. */
function parseRange(header: string | undefined, ifRange: string | undefined, entry: Entry): Range | 'unsatisfiable' | undefined {
    const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
    if (!match || (!match[1] && !match[2]) || (ifRange !== undefined && ifRange !== entry.etag)) {
        return undefined;
    }
    const start = match[1] ? Number(match[1]) : Math.max(0, entry.size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), entry.size - 1) : entry.size - 1;
    return start > end ? 'unsatisfiable' : { start, end };
}
