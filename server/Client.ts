import { ProtocolError } from '@/network/online/ByteStream';
import {
    CLOSE_BROKEN_RULES, CLOSE_REFUSED, HEARTBEAT, MAX_LOBBY_MESSAGE_BYTES, parseClientMessage,
} from '@/network/online/protocol';
import { RateLimit } from '@/network/online/RateLimit';
import type { Lobby } from './Lobby';
import type { Log } from './Log';
import type { Session } from './Session';
import type { WebSocketMessage } from './ws/FrameReader';
import type { ConnectionHandler, WebSocketConnection } from './ws/WebSocketConnection';

const HELLO_MILLIS = 10000;

/** One line into the server: who is at its other end, how much he may send, and what happens to nonsense. */
export class Client implements ConnectionHandler {
    private connection!: WebSocketConnection;
    private session?: Session;
    private readonly helloTimer: NodeJS.Timeout;
    private readonly textLimit = new RateLimit(60, 20);
    private readonly byteLimit = new RateLimit(400, 120);

    constructor(private readonly address: string, private readonly lobby: Lobby, private readonly log: Log, private readonly onClosed: () => void) {
        this.helloTimer = setTimeout(() => this.connection.close(CLOSE_REFUSED, 'protocol'), HELLO_MILLIS);
    }

    attach(connection: WebSocketConnection): void {
        this.connection = connection;
    }

    message(message: WebSocketMessage): void {
        try {
            this.receive(message);
        }
        catch (error) {
            if (!(error instanceof ProtocolError)) {
                this.log.error('client.failed', error);
            }
            else {
                this.log.warn('client.broken-rules', { why: error.message });
            }
            this.connection.close(CLOSE_BROKEN_RULES, 'broken-rules');
        }
    }

    drain(): void {
        this.session?.room?.drain(this.session);
    }

    closed(): void {
        clearTimeout(this.helloTimer);
        if (this.session?.isConnectedBy(this.connection)) {
            this.lobby.exit(this.session);
        }
        this.onClosed();
    }

    private receive(message: WebSocketMessage): void {
        const isText = typeof message === 'string';
        if (!(isText ? this.textLimit : this.byteLimit).take(1, Date.now())) {
            throw new ProtocolError('Too many messages');
        }
        if (!isText) {
            this.receiveBytes(message);
            return;
        }
        if (message.length > MAX_LOBBY_MESSAGE_BYTES) {
            throw new ProtocolError('Message too long');
        }
        const parsed = parseClientMessage(message);
        if (this.session) {
            this.lobby.handle(this.session, parsed);
            return;
        }
        if (parsed.type !== 'hello') {
            throw new ProtocolError('Did not introduce himself');
        }
        clearTimeout(this.helloTimer);
        const entered = this.lobby.enter(parsed, this.address, this.connection);
        if (typeof entered === 'string') {
            this.connection.close(CLOSE_REFUSED, entered);
        }
        else {
            this.session = entered;
        }
    }

    private receiveBytes(bytes: Uint8Array): void {
        if (bytes[0] === HEARTBEAT[0]) {
            this.connection.send(HEARTBEAT);
        }
        else if (this.session) {
            this.lobby.handleBytes(this.session, bytes);
        }
        else {
            throw new ProtocolError('Did not introduce himself');
        }
    }
}
