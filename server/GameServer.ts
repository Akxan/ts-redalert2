import { readFileSync } from 'node:fs';
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import type { Socket } from 'node:net';
import { PROTOCOL_VERSION, SOCKET_PATH } from '@/network/online/protocol';
import { MAX_MATCH_MESSAGE_BYTES } from '@/network/online/matchMessages';
import { AddressCounts } from './AddressCounts';
import { Client } from './Client';
import { DownloadPacer } from './DownloadPacer';
import { Lobby } from './Lobby';
import type { Log } from './Log';
import { RequestBrake } from './RequestBrake';
import { DESK_PATH, RoomDesk } from './RoomDesk';
import type { Settings } from './Settings';
import { StaticFiles } from './StaticFiles';
import { visitorOf } from './visitorOf';
import { acceptResponse, checkHandshake, isAllowedOrigin, refusalResponse, type Refusal } from './ws/handshake';
import { WebSocketConnection, type ConnectionLimits } from './ws/WebSocketConnection';

export const HEALTH_PATH = '/healthz';
const STOP_MILLIS = 3000;
const SWEEP_MILLIS = 60000;
/** Whoever takes nothing for this long is gone. Node waits up to twice as long when an answer is half sent. */
const STALL_MILLIS = 30000;
/** An unread answer costs about 170 KB of memory. Behind one address there may be many players who open the page together. */
const MAX_REQUESTS_PER_ADDRESS = 400;
const MAX_SOCKETS_WITHOUT_LINE = 1000;
const LINE_LIMITS: ConnectionLimits = {
    maxMessageBytes: MAX_MATCH_MESSAGE_BYTES,
    maxBufferedBytes: 2 * 1024 * 1024,
    pingMillis: 5000,
    silenceMillis: 15000,
};

/** The whole server: files, health address and the lines of the players on one port. */
export class GameServer {
    private readonly brake = new RequestBrake();
    private readonly requestCounts = new AddressCounts();
    private readonly desk = new RoomDesk();
    private readonly lineCounts = new AddressCounts();
    private readonly lines = new Set<WebSocketConnection>();
    private readonly startedAt = Date.now();

    private constructor(
        private readonly server: Server, private readonly lobby: Lobby, private readonly files: StaticFiles,
        private readonly settings: Settings, private readonly log: Log,
    ) {
        server.on('request', this.handleRequest);
        server.on('upgrade', this.handleUpgrade);
        // Slow requests and slow readers must not hold a place forever.
        server.requestTimeout = 30000;
        server.headersTimeout = 15000;
        server.timeout = STALL_MILLIS;
        server.maxConnections = this.maxLines + MAX_SOCKETS_WITHOUT_LINE;
        setInterval(() => this.brake.forgetOld(Date.now()), SWEEP_MILLIS).unref();
    }

    static async start(settings: Settings, log: Log): Promise<GameServer> {
        const lobby = new Lobby(settings, log);
        const files = await StaticFiles.scan(settings.staticDir, new DownloadPacer(settings.downloadMbit, () => lobby.isMatchRunning));
        const server = settings.tlsCert
            ? createHttpsServer({ cert: readFileSync(settings.tlsCert), key: readFileSync(settings.tlsKey) })
            : createHttpServer();
        const gameServer = new GameServer(server, lobby, files, settings, log);
        await new Promise<void>((resolve, reject) => {
            server.once('error', reject);
            server.listen(settings.port, settings.host, () => {
                server.off('error', reject);
                resolve();
            });
        });
        log.info('server.start', { port: gameServer.port, files: files.fileCount, password: settings.password !== '', tls: settings.tlsCert !== '' });
        if (files.refusedCount) {
            log.warn('files.original-game', { refused: files.refusedCount });
        }
        files.compress().catch((error) => log.error('files.compress', error));
        return gameServer;
    }

    get port(): number {
        const address = this.server.address();
        return typeof address === 'object' && address ? address.port : this.settings.port;
    }

    /** Whoever comes back may hold a new line before the old one is given up. */
    private get maxLines(): number {
        return this.settings.maxClients * 2;
    }

    /** Tells everybody, then ends; whoever does not hang up in time is cut off. */
    async stop(): Promise<void> {
        this.log.info('server.stop', { lines: this.lines.size });
        this.lobby.stop();
        this.lines.forEach((line) => line.close(1001, 'server-stopping'));
        const closed = new Promise<void>((resolve) => this.server.close(() => resolve()));
        const timer = setTimeout(() => this.server.closeAllConnections(), STOP_MILLIS);
        await closed;
        clearTimeout(timer);
    }

    private readonly handleRequest = (request: IncomingMessage, response: ServerResponse): void => {
        const address = this.addressOf(request), cut = (): void => void request.socket.destroy();
        if (this.requestCounts.of(address) >= MAX_REQUESTS_PER_ADDRESS) {
            cut();
            return;
        }
        this.requestCounts.add(address);
        // Comes when the answer has been sent and when the visitor is gone.
        request.once('close', () => this.requestCounts.remove(address));
        this.brake.pass(address, () => this.answer(request, response), cut);
    };

    private answer(request: IncomingMessage, response: ServerResponse): void {
        if (request.url === HEALTH_PATH) {
            this.reportHealth(response);
        }
        else if (request.url === SOCKET_PATH) {
            this.answerSearch(request, response);
        }
        else if (request.url === DESK_PATH) {
            this.answerDesk(request, response);
        }
        else {
            this.files.handle(request, response);
        }
    }

    /** A page only offers online play when it finds a server that would talk to it. */
    private answerSearch({ headers }: IncomingMessage, response: ServerResponse): void {
        const isAllowed = isAllowedOrigin(headers.origin, headers.host, this.settings.allowedOrigins);
        response.writeHead(isAllowed ? 200 : 403, {
            'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin',
            ...(isAllowed && headers.origin && { 'Access-Control-Allow-Origin': headers.origin }),
        });
        response.end(isAllowed ? JSON.stringify({ protocol: PROTOCOL_VERSION }) : undefined);
    }

    /** Rooms without a server: only their computers find each other here. */
    private answerDesk(request: IncomingMessage, response: ServerResponse): void {
        const { headers: { origin, host } } = request;
        if (isAllowedOrigin(origin, host, this.settings.allowedOrigins)) {
            this.desk.handle(request, response, this.addressOf(request));
        }
        else {
            response.writeHead(403).end();
            request.resume();
        }
    }

    private reportHealth(response: ServerResponse): void {
        const body = JSON.stringify({
            status: 'ok',
            uptimeSeconds: Math.round((Date.now() - this.startedAt) / 1000),
            players: this.lobby.playerCount,
            rooms: this.lobby.roomCount,
            matches: this.lobby.matchCount,
            memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        });
        response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) });
        response.end(body);
    }

    private readonly handleUpgrade = (request: IncomingMessage, socket: Socket, head: Buffer): void => {
        // Without a listener an aborted handshake would end the process.
        socket.on('error', () => socket.destroy());
        const address = this.addressOf(request);
        const refusal = this.checkUpgrade(request, address);
        if (refusal) {
            socket.end(refusalResponse(refusal));
            return;
        }
        socket.write(acceptResponse(request.headers['sec-websocket-key'] as string));
        this.lineCounts.add(address);
        const client = new Client(address, this.lobby, this.log, () => {
            this.lines.delete(line);
            this.lineCounts.remove(address);
        });
        const line = new WebSocketConnection(socket, client, LINE_LIMITS);
        client.attach(line);
        this.lines.add(line);
        line.begin(head);
    };

    private checkUpgrade(request: IncomingMessage, address: string): Refusal | undefined {
        if (request.url?.split('?')[0] !== SOCKET_PATH) {
            return { status: 404, reason: 'Not Found' };
        }
        const isFull = this.lines.size >= this.maxLines || this.lineCounts.of(address) >= this.settings.maxClientsPerAddress;
        if (isFull || !this.brake.admits(address)) {
            return { status: 503, reason: 'Service Unavailable' };
        }
        return checkHandshake(request, this.settings.allowedOrigins);
    }

    private addressOf(request: IncomingMessage): string {
        const forwarded = this.settings.trustProxy ? String(request.headers['x-forwarded-for'] ?? '').split(',').pop()?.trim() : '';
        return visitorOf(forwarded || request.socket.remoteAddress || 'unknown');
    }
}
