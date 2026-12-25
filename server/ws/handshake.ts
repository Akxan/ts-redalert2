import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

const PROTOCOL_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export interface Refusal {
    status: number;
    reason: string;
    headers?: string[];
}

/** Answer to Sec-WebSocket-Key (RFC 6455, section 4.2.2). */
export function computeAccept(key: string): string {
    return createHash('sha1').update(key + PROTOCOL_GUID).digest('base64');
}

/** Checks the opening handshake; returns why it is refused, or nothing. */
export function checkHandshake(request: IncomingMessage, allowedOrigins: readonly string[]): Refusal | undefined {
    const { headers } = request;
    if (request.method !== 'GET' || request.httpVersion === '1.0') {
        return { status: 405, reason: 'Method Not Allowed' };
    }
    if (headers.upgrade?.toLowerCase() !== 'websocket' || !/\bupgrade\b/i.test(headers.connection ?? '')) {
        return { status: 400, reason: 'Bad Request' };
    }
    if (headers['sec-websocket-version'] !== '13') {
        return { status: 426, reason: 'Upgrade Required', headers: ['Sec-WebSocket-Version: 13'] };
    }
    const key = headers['sec-websocket-key'];
    if (typeof key !== 'string' || Buffer.from(key, 'base64').length !== 16) {
        return { status: 400, reason: 'Bad Request' };
    }
    if (!isAllowedOrigin(headers.origin, headers.host, allowedOrigins)) {
        return { status: 403, reason: 'Forbidden' };
    }
    return undefined;
}

export function acceptResponse(key: string): string {
    return [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${computeAccept(key)}`,
        '', '',
    ].join('\r\n');
}

export function refusalResponse({ status, reason, headers = [] }: Refusal): string {
    return [`HTTP/1.1 ${status} ${reason}`, 'Connection: close', 'Content-Length: 0', ...headers, '', ''].join('\r\n');
}

/**
 * Browsers always name the page a socket was opened from. Only the game's own page may use the server,
 * otherwise any web site could speak through the browser of a player.
 */
export function isAllowedOrigin(origin: string | undefined, host: string | undefined, allowedOrigins: readonly string[]): boolean {
    if (origin === undefined || allowedOrigins.includes(origin)) {
        return true;
    }
    try {
        return new URL(origin).host === host?.toLowerCase();
    }
    catch {
        return false;
    }
}
