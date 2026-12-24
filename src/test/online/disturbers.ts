import { randomBytes } from "node:crypto";
import { connect, type Socket } from "node:net";
import { FINGERPRINT } from "./serverFixture";
import { PROTOCOL_VERSION, SOCKET_PATH } from "@/network/online/protocol";

/** A frame as a client has to send it: masked, here with zeros. */
function frame(opcode: number, payload: Uint8Array, claimedLength = payload.length): Buffer {
    const length = Buffer.alloc(8);
    length.writeBigUInt64BE(BigInt(claimedLength));
    const head = claimedLength < 126 ? [0x80 | claimedLength] : claimedLength < 65536 ? [0xfe, ...length.subarray(6)] : [0xff, ...length];
    return Buffer.concat([Buffer.from([0x80 | opcode, ...head]), Buffer.alloc(4), payload]);
}

const HELLO = frame(1, Buffer.from(JSON.stringify({ type: "hello", protocol: PROTOCOL_VERSION, name: "Nuisance", fingerprint: FINGERPRINT })));

/** Visitors that make trouble in every way that costs a server something. Each one comes back as soon as it is thrown out. */
export function disturb(url: string): { describe(): string; stop(): void } {
    const { hostname, port } = new URL(url), sockets = new Set<Socket>(), counts: Record<string, number> = {};
    let isStopped = false;
    const keepOpening = (kind: string, begin: (socket: Socket) => void): void => {
        if (isStopped) {
            return;
        }
        counts[kind] = (counts[kind] ?? 0) + 1;
        const socket = connect(Number(port), hostname, () => begin(socket));
        sockets.add(socket);
        socket.on("error", () => { });
        socket.on("close", () => {
            sockets.delete(socket);
            setTimeout(() => keepOpening(kind, begin), 20);
        });
    };
    const upgrade = `GET ${SOCKET_PATH} HTTP/1.1\r\nHost: ${hostname}:${port}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${randomBytes(16).toString("base64")}\r\n\r\n`;
    const askAndNeverRead = (socket: Socket, question: string | Uint8Array): void => {
        socket.pause();
        socket.write(question);
        // It would not even notice that the server has given it up.
        setTimeout(() => socket.destroy(), 20000);
    };
    const kinds: [string, number, (socket: Socket) => void][] = [
        ["lines with garbage", 10, (socket) => socket.write(Buffer.concat([Buffer.from(upgrade), randomBytes(5000)]))],
        ["floods of messages", 5, (socket) => socket.write(Buffer.concat([Buffer.from(upgrade), ...Array.from({ length: 5000 }, () => frame(2, new Uint8Array(20)))]))],
        ["messages of gigabytes", 5, (socket) => socket.write(Buffer.concat([Buffer.from(upgrade), HELLO, frame(2, new Uint8Array(1000), 4e9)]))],
        ["lines that never read", 10, (socket) => askAndNeverRead(socket, Buffer.concat([Buffer.from(upgrade), HELLO]))],
        ["downloads that never read", 10, (socket) => askAndNeverRead(socket, "GET /pack.dat HTTP/1.1\r\nHost: game\r\n\r\n".repeat(20))],
        ["requests that never end", 50, (socket) => socket.write("GET / HTTP/1.1\r\nHost: game")],
        ["requests without pause", 5, (socket) => {
            const ask = (): boolean => socket.write(`GET /?${Math.random()} HTTP/1.1\r\nHost: game\r\n\r\n`);
            socket.on("data", ask);
            ask();
        }],
    ];
    kinds.forEach(([kind, count, begin]) => Array.from({ length: count }, () => keepOpening(kind, begin)));
    return {
        describe: () => Object.entries(counts).map(([kind, count]) => `${count} ${kind}`).join(", "),
        stop: () => {
            isStopped = true;
            sockets.forEach((socket) => socket.destroy());
        },
    };
}
