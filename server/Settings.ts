import { resolve } from 'node:path';

export interface Settings {
    host: string;
    port: number;
    staticDir: string;
    /** Asked from everybody who wants to play; empty means open to all. */
    password: string;
    maxClients: number;
    maxClientsPerAddress: number;
    maxRooms: number;
    reconnectSeconds: number;
    /** How long the others wait for a computer that has a line but does not get ready, or does not catch up. */
    loadSeconds: number;
    /** Speed of all downloads together while a match is running; 0 means no limit. */
    downloadMbit: number;
    allowedOrigins: string[];
    /** Take the address of a client from X-Forwarded-For; only right behind a proxy of one's own. */
    trustProxy: boolean;
    tlsCert: string;
    tlsKey: string;
}

type Environment = Record<string, string | undefined>;

/** Reads the settings of the server from environment variables. A wrong value stops the start with a clear message. */
export function readSettings(env: Environment, defaultStaticDir: string): Settings {
    return {
        host: env.HOST ?? '0.0.0.0',
        port: readNumber(env, 'PORT', 8080, 0, 65535),
        staticDir: resolve(env.STATIC_DIR ?? defaultStaticDir),
        password: env.SERVER_PASSWORD ?? '',
        maxClients: readNumber(env, 'MAX_CLIENTS', 64, 1, 1000),
        maxClientsPerAddress: readNumber(env, 'MAX_CLIENTS_PER_ADDRESS', 16, 1, 1000),
        maxRooms: readNumber(env, 'MAX_ROOMS', 16, 1, 200),
        reconnectSeconds: readNumber(env, 'RECONNECT_SECONDS', 120, 10, 1800),
        loadSeconds: readNumber(env, 'LOAD_SECONDS', 600, 30, 1800),
        downloadMbit: readNumber(env, 'DOWNLOAD_MBIT', 50, 0, 10000),
        allowedOrigins: (env.ALLOWED_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean),
        trustProxy: env.TRUST_PROXY === '1',
        tlsCert: env.TLS_CERT ?? '',
        tlsKey: env.TLS_KEY ?? '',
    };
}

function readNumber(env: Environment, name: string, fallback: number, min: number, max: number): number {
    const text = env[name];
    if (text === undefined || text === '') {
        return fallback;
    }
    const value = Number(text);
    if (!Number.isInteger(value) || value < min || value > max) {
        throw new Error(`${name} must be a whole number from ${min} to ${max}, not "${text}"`);
    }
    return value;
}
