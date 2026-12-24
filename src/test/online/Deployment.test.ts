import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { SOCKET_PATH } from "@/network/online/protocol";
import { PACK_BYTES, RunningServer, until } from "./serverFixture";

const folder = mkdtempSync(join(tmpdir(), "ra2-deployment-"));
const files = join(folder, "files"), key = join(folder, "key.pem"), cert = join(folder, "cert.pem");
const TEXT = "The page of the game. ".repeat(200);

/** Puts a file with both compressed copies into the folder; the content of a copy tells which one it is. */
function writeWithCopies(name: string, copiesAreOlder: boolean): void {
    const path = join(files, name), now = Date.now() / 1000;
    writeFileSync(path, TEXT);
    writeFileSync(`${path}.br`, brotliCompressSync(`${name}.br`));
    writeFileSync(`${path}.gz`, gzipSync(`${name}.gz`));
    [`${path}.br`, `${path}.gz`].forEach((copy) => utimesSync(copy, now, copiesAreOlder ? now - 60 : now + 1));
}

function getFile(server: RunningServer, name: string, encoding: string): Promise<Response> {
    return fetch(`${server.url}/${name}`, { headers: { "accept-encoding": encoding } });
}

/** Resolves with false when the server refuses the line. */
function openLine(url: string, options: Record<string, unknown> = {}): Promise<WebSocket | false> {
    return new Promise((resolve) => {
        const socket = new WebSocket(url, options as unknown as string[]);
        socket.onopen = () => resolve(socket);
        socket.onerror = () => resolve(false);
    });
}

beforeAll(() => mkdirSync(files));
afterAll(() => rmSync(folder, { recursive: true }));

describe("the folder of the page", () => {
    let server: RunningServer;
    beforeAll(async () => {
        writeWithCopies("ready.txt", false);
        writeWithCopies("edited.txt", true);
        writeFileSync(join(files, "ra2cd.mix"), TEXT);
        ["ra2.mix", "LANGUAGE.MIX", "audio.bag", "intro.bik"].forEach((name) => writeFileSync(join(files, name), TEXT));
        server = await RunningServer.start({ STATIC_DIR: files });
    }, 60000);
    afterAll(() => server.stop());

    test("the compressed copies of the build are handed out as they are", async () => {
        expect(await (await getFile(server, "ready.txt", "gzip, br")).text()).toBe("ready.txt.br");
        expect(await (await getFile(server, "ready.txt", "gzip")).text()).toBe("ready.txt.gz");
        expect(await (await getFile(server, "ready.txt", "identity")).text()).toBe(TEXT);
        expect((await getFile(server, "ready.txt.br", "identity")).status).toBe(404);
    });

    test("a file that was changed on the server replaces its older copies", async () => {
        expect(await (await getFile(server, "edited.txt", "gzip, br")).text()).toBe(TEXT);
    });

    test("archives of the original game stay where they are", async () => {
        for (const name of ["ra2.mix", "LANGUAGE.MIX", "audio.bag", "intro.bik"]) {
            expect((await getFile(server, name, "br")).status).toBe(404);
        }
        expect(await (await getFile(server, "ra2cd.mix", "br")).text()).toBe(TEXT);
        expect(server.log.some((line) => line.includes("files.original-game refused=4"))).toBe(true);
    });
});

test("behind a proxy the limit counts the visitor the proxy has seen, not what the visitor claims", async () => {
    const server = await RunningServer.start({ TRUST_PROXY: "1", MAX_CLIENTS_PER_ADDRESS: "1" });
    const url = server.url.replace("http", "ws") + SOCKET_PATH;
    const from = (forwarded: string) => openLine(url, { headers: { "X-Forwarded-For": forwarded } });
    expect(await from("203.0.113.1")).toBeTruthy();
    expect(await from("203.0.113.1")).toBe(false);
    expect(await from("198.51.100.7, 203.0.113.1")).toBe(false);
    expect(await from("203.0.113.1, 203.0.113.2")).toBeTruthy();
    expect(await from("2001:db8:1:2::1")).toBeTruthy();
    expect(await from("2001:db8:1:2::2")).toBe(false);
    await server.stop();
}, 60000);

test("whoever asks for a lot and reads nothing is cut off, the others notice nothing", async () => {
    const server = await RunningServer.start({ TRUST_PROXY: "1" });
    const from = (address: string) => ({ headers: { "X-Forwarded-For": address } });
    const getSize = async (address: string) => (await (await fetch(`${server.url}/pack.dat`, from(address))).arrayBuffer()).byteLength;
    for (let i = 0; i < 450; i++) {
        await fetch(`${server.url}/pack.dat`, { ...from("203.0.113.1"), method: "HEAD" });
    }
    let cut = 0;
    const deaf = Array.from({ length: 30 }, () => connect(server.port, "127.0.0.1", function () {
        this.pause().write("GET /pack.dat HTTP/1.1\r\nHost: game\r\nX-Forwarded-For: 203.0.113.1\r\n\r\n".repeat(20));
    }).on("error", () => { }).on("close", () => cut++));
    await until(() => cut);
    expect(await getSize("203.0.113.2")).toBe(PACK_BYTES);
    expect(await getSize("203.0.113.1").catch(() => 0)).toBe(0);
    deaf.forEach((socket) => socket.destroy());
    await until(() => cut === deaf.length);
    expect(await getSize("203.0.113.1")).toBe(PACK_BYTES);
    await server.stop();
}, 60000);

test("without a proxy such a header changes nothing", async () => {
    const server = await RunningServer.start({ MAX_CLIENTS_PER_ADDRESS: "1" });
    const url = server.url.replace("http", "ws") + SOCKET_PATH;
    expect(await openLine(url)).toBeTruthy();
    expect(await openLine(url, { headers: { "X-Forwarded-For": "203.0.113.1" } })).toBe(false);
    await server.stop();
}, 60000);

test.skipIf(!Bun.which("openssl"))("with a certificate of its own the server speaks HTTPS", async () => {
    spawnSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2", "-subj", "/CN=localhost", "-keyout", key, "-out", cert]);
    const server = await RunningServer.start({ TLS_CERT: cert, TLS_KEY: key });
    const url = server.url.replace("http", "https"), tls = { rejectUnauthorized: false };
    expect(await (await fetch(url, { tls } as RequestInit)).text()).toContain("<title>Game</title>");
    expect(await openLine(url.replace("http", "ws") + SOCKET_PATH, { tls, headers: { Origin: url } })).toBeTruthy();
    expect(await openLine(url.replace("http", "ws") + SOCKET_PATH, { tls, headers: { Origin: "https://elsewhere.example" } })).toBe(false);
    await server.stop();
}, 60000);
