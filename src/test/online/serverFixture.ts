import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
import { OnlineClient, type OnlineMatch } from "@/network/online/OnlineClient";
import type { RoomOptions } from "@/network/online/gameOptions";
import { digestMap } from "@/network/online/MapTransfer";
import { FINGERPRINT_PARTS, SOCKET_PATH, type Fingerprint, type OnlineErrorCode, type RoomState } from "@/network/online/protocol";
import { ServerLine } from "@/network/online/ServerLine";

const root = join(import.meta.dir, "../../..");
/** A file that does not fit into the buffers between the server and a visitor. */
export const PACK_BYTES = 4_000_000;

export const FINGERPRINT = Object.fromEntries(FINGERPRINT_PARTS.map((part) => [part, `${part}-1`])) as Fingerprint;
export const CUSTOM_MAP = Buffer.concat([Buffer.from("[Basic]\n[Map]\n[IsoMapPack5]\n1="), Buffer.from(randomBytes(150000).toString("base64"))]);

export function createOptions(map?: Uint8Array): RoomOptions {
    return {
        gameMode: 1, gameSpeed: 6, credits: 10000, unitCount: 10, shortGame: true, superWeapons: true, buildOffAlly: true,
        mcvRepacks: true, cratesAppear: true, hostTeams: false, destroyableBridges: true, multiEngineer: false,
        noDogEngiKills: false, instantCapture: false, delayedOils: false, balanceChanges: false, burningTrees: false, breakableTerrain: false, conduction: false,
        mapName: map ? "own.map" : "official.map", mapTitle: "Test", mapDigest: map ? digestMap(map) : "ab12",
        mapSizeBytes: map?.length ?? 1000, maxSlots: 4, mapOfficial: !map,
    };
}

/** The real server, bundled and run by plain Node as on the machine of the player. */
export class RunningServer {
    readonly log: string[] = [];
    port = 0;
    private constructor(private readonly directory: string, private readonly process: ChildProcess) { }

    static async start(settings: Record<string, string> = {}): Promise<RunningServer> {
        const directory = mkdtempSync(join(tmpdir(), "ra2-server-"));
        const vite = join(dirname(Bun.resolveSync("vite/package.json", root)), "bin/vite.js");
        const built = spawnSync("node", [vite, "build", "--config", "vite.server.config.ts", "--outDir", directory, "--logLevel", "error"], { cwd: root });
        if (built.status) {
            throw new Error(String(built.stderr));
        }
        const files = join(directory, "files");
        mkdirSync(join(files, "assets"), { recursive: true });
        writeFileSync(join(files, "index.html"), `<!doctype html><title>Game</title>${"<p>text</p>".repeat(500)}`);
        writeFileSync(join(files, "assets/index-B1x_9aZq.js"), "export const value = 1;\n".repeat(500));
        writeFileSync(join(files, "pack.dat"), Buffer.alloc(PACK_BYTES));
        const child = spawn("node", [join(directory, "server.mjs")], {
            env: { PATH: process.env.PATH, HOST: "127.0.0.1", PORT: "0", STATIC_DIR: files, ...settings },
            stdio: ["ignore", "pipe", "inherit"],
        });
        const server = new RunningServer(directory, child);
        await server.waitForStart();
        return server;
    }

    get url(): string {
        return `http://127.0.0.1:${this.port}`;
    }

    get pid(): number {
        return this.process.pid!;
    }

    get memoryMb(): Promise<number> {
        return fetch(`${this.url}/healthz`).then((response) => response.json()).then((health) => health.memoryMb);
    }

    /** Returns the exit code of the process. */
    async stop(): Promise<number | null> {
        const exited = new Promise<number | null>((resolve) => this.process.once("exit", resolve));
        this.process.kill("SIGTERM");
        const code = await exited;
        rmSync(this.directory, { recursive: true });
        return code;
    }

    private waitForStart(): Promise<void> {
        return new Promise((resolve, reject) => {
            this.process.once("exit", (code) => reject(new Error(`The server ended with ${code}`)));
            this.process.stdout!.on("data", (data) => {
                this.log.push(...String(data).trim().split("\n"));
                const started = this.log.find((line) => line.includes("server.start"));
                if (started && !this.port) {
                    this.port = Number(/port=(\d+)/.exec(started)![1]);
                    resolve();
                }
            });
        });
    }
}

/** A computer without a screen that visits the server. */
export class Visitor {
    readonly client: OnlineClient;
    readonly errors: OnlineErrorCode[] = [];
    readonly chat: string[] = [];
    readonly matches: OnlineMatch[] = [];
    readonly kept: string[] = [];
    /** While this is set, every try to come back fails. */
    away = false;
    private readonly sockets: WebSocket[] = [];

    constructor(server: RunningServer, name: string, private readonly own: {
        maps?: Uint8Array[]; fingerprint?: Fingerprint; password?: string; storage?: Map<string, string>;
    } = {}) {
        const line = new ServerLine(server.url.replace("http", "ws") + SOCKET_PATH, (url) => {
            const socket = new WebSocket(this.away ? "ws://127.0.0.1:1" : url);
            this.sockets.push(socket);
            return socket;
        });
        const storage = own.storage ?? new Map<string, string>();
        this.client = new OnlineClient(line, {
            find: async (map, digest) => map === "official.map" ? new Uint8Array(1000) : own.maps?.find((bytes) => digestMap(bytes) === digest),
            keep: async (map) => void this.kept.push(map),
        }, { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => void storage.set(key, value) });
        this.client.onError.subscribe((code) => this.errors.push(code));
        this.client.onChat.subscribe(({ name: from, text }) => this.chat.push(`${from}: ${text}`));
        this.client.onMatch.subscribe((match) => this.matches.push(match));
        this.client.connect({ name, fingerprint: own.fingerprint ?? FINGERPRINT, password: own.password });
    }

    get room(): RoomState | undefined {
        return this.client.room;
    }

    /** The line breaks as when a cable is pulled; the client comes back by itself. */
    breakLine(): void {
        this.sockets.at(-1)!.close();
    }
}

export async function until(condition: () => unknown, millis = 5000): Promise<void> {
    const end = Date.now() + millis;
    while (!condition()) {
        if (Date.now() > end) {
            throw new Error(`Did not happen within ${millis} ms: ${condition}`);
        }
        await Bun.sleep(5);
    }
}
