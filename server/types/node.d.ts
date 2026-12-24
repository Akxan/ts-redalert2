/**
 * The part of Node that the server uses. The project does without the package with the complete types;
 * remove this file once "@types/node" is among the dependencies.
 */
declare namespace NodeJS {
    interface Timeout {
        unref(): this;
    }
}

declare function setTimeout(callback: () => void, millis?: number): NodeJS.Timeout;
declare function clearTimeout(timer: NodeJS.Timeout | undefined): void;
declare function setInterval(callback: () => void, millis?: number): NodeJS.Timeout;
declare function clearInterval(timer: NodeJS.Timeout | undefined): void;
declare const console: Record<'log' | 'warn' | 'error', (...values: unknown[]) => void>;
declare const process: {
    env: Record<string, string | undefined>;
    exit(code: number): never;
    once(signal: 'SIGTERM' | 'SIGINT', listener: () => void): void;
    memoryUsage(): { rss: number };
};

interface ImportMeta {
    url: string;
}

declare class TextEncoder {
    encode(text: string): Uint8Array;
}
declare class TextDecoder {
    constructor(label: string, options?: { fatal?: boolean });
    decode(bytes: Uint8Array): string;
}
declare class URL {
    constructor(url: string);
    readonly host: string;
}

declare class Buffer extends Uint8Array {
    static from(source: string, encoding?: 'utf8' | 'base64'): Buffer;
    static from(source: Uint8Array): Buffer;
    static allocUnsafe(size: number): Buffer;
    static concat(parts: readonly Uint8Array[], length?: number): Buffer;
    static byteLength(text: string): number;
    toString(encoding?: 'utf8' | 'hex' | 'base64' | 'latin1'): string;
    subarray(start?: number, end?: number): Buffer;
    readUInt16BE(offset: number): number;
    writeUInt16BE(value: number, offset: number): number;
    writeUInt32BE(value: number, offset: number): number;
}

declare module 'node:crypto' {
    interface Hash {
        update(data: string | Uint8Array): Hash;
        digest(): Buffer;
        digest(encoding: 'hex' | 'base64'): string;
    }
    export function createHash(algorithm: 'sha1' | 'sha256'): Hash;
    export function randomBytes(size: number): Buffer;
    export function randomInt(max: number): number;
    export function randomUUID(): string;
    export function timingSafeEqual(one: Uint8Array, other: Uint8Array): boolean;
}

declare module 'node:net' {
    export interface Socket {
        readonly remoteAddress?: string;
        readonly writableLength: number;
        setNoDelay(on: boolean): this;
        setTimeout(millis: number): this;
        write(data: string | Uint8Array): boolean;
        end(data?: string): this;
        destroy(): this;
        resume(): this;
        on(event: 'data', listener: (chunk: Buffer) => void): this;
        on(event: 'drain' | 'end' | 'close' | 'error', listener: () => void): this;
        off(event: 'data', listener: (chunk: Buffer) => void): this;
    }
    export function isIPv6(address: string): boolean;
}

declare module 'node:http' {
    import type { Socket } from 'node:net';
    export interface IncomingMessage {
        readonly method?: string;
        readonly url?: string;
        readonly httpVersion: string;
        readonly socket: Socket;
        readonly headers: Record<string, string | undefined>;
        once(event: 'close', listener: () => void): this;
    }
    export interface ServerResponse {
        writeHead(status: number, headers?: Record<string, string | number>): this;
        end(body?: string | Uint8Array): this;
        destroy(): this;
        on(event: 'close', listener: () => void): this;
    }
    export interface Server {
        requestTimeout: number;
        headersTimeout: number;
        timeout: number;
        maxConnections: number;
        listen(port: number, host: string, callback: () => void): this;
        close(callback: () => void): this;
        closeAllConnections(): void;
        address(): { port: number } | string | null;
        on(event: 'request', listener: (request: IncomingMessage, response: ServerResponse) => void): this;
        on(event: 'upgrade', listener: (request: IncomingMessage, socket: Socket, head: Buffer) => void): this;
        once(event: 'error', listener: (error: Error) => void): this;
        off(event: 'error', listener: (error: Error) => void): this;
    }
    export function createServer(): Server;
}

declare module 'node:https' {
    import type { Server } from 'node:http';
    export function createServer(options: { cert: Uint8Array; key: Uint8Array }): Server;
}

declare module 'node:fs' {
    export function createReadStream(path: string, range?: { start: number; end: number }): AsyncIterable<Uint8Array>;
    export function readFileSync(path: string): Buffer;
}

declare module 'node:fs/promises' {
    interface Item {
        readonly name: string;
        isDirectory(): boolean;
        isFile(): boolean;
    }
    export function readdir(path: string, options: { withFileTypes: true }): Promise<Item[]>;
    export function readFile(path: string): Promise<Buffer>;
    export function stat(path: string): Promise<{ size: number; mtimeMs: number }>;
}

declare module 'node:path' {
    export const sep: string;
    export function dirname(path: string): string;
    export function extname(path: string): string;
    export function join(...parts: string[]): string;
    export function relative(from: string, to: string): string;
    export function resolve(...parts: string[]): string;
}

declare module 'node:perf_hooks' {
    export const performance: { now(): number };
}

declare module 'node:stream' {
    import type { ServerResponse } from 'node:http';
    export function pipeline(
        source: Iterable<Uint8Array> | AsyncIterable<Uint8Array>, pass: (chunks: AsyncIterable<Uint8Array>) => AsyncIterable<Uint8Array>,
        target: ServerResponse, callback: () => void,
    ): void;
}

declare module 'node:url' {
    export function fileURLToPath(url: string): string;
}

declare module 'node:util' {
    export function promisify<Options>(
        action: (input: Uint8Array, options: Options, callback: (error: Error | null, result: Buffer) => void) => void,
    ): (input: Uint8Array, options: Options) => Promise<Buffer>;
}

declare module 'node:zlib' {
    type Callback = (error: Error | null, result: Buffer) => void;
    export const constants: { BROTLI_PARAM_QUALITY: number; BROTLI_PARAM_SIZE_HINT: number };
    export function brotliCompress(input: Uint8Array, options: { params: Record<number, number> }, callback: Callback): void;
    export function gzip(input: Uint8Array, options: { level: number }, callback: Callback): void;
}
