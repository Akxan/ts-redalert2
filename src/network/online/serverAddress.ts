import { SOCKET_PATH } from './protocol';

const ANSWER_MILLIS = 5000;

/** Address for the line to the server: that of the page, or another one from the configuration. */
export function resolveServerUrl(pageUrl: string, configured?: string): string {
    const url = new URL(toUrl(configured, pageUrl) ?? SOCKET_PATH, pageUrl);
    if (url.pathname === '/') {
        url.pathname = SOCKET_PATH;
    }
    url.protocol = url.protocol.replace('http', 'ws');
    return url.href;
}

/** Whether a server for online play answers there. Other servers may hand out the page itself instead. */
export async function isServerReachable(serverUrl: string): Promise<boolean> {
    try {
        const response = await fetch(serverUrl.replace(/^ws/, 'http'), { cache: 'no-store', signal: AbortSignal.timeout(ANSWER_MILLIS) });
        return response.ok && Boolean(response.headers.get('Content-Type')?.includes('json'));
    }
    catch {
        return false;
    }
}

function toUrl(configured: string | undefined, pageUrl: string): URL | undefined {
    if (!configured) {
        return undefined;
    }
    try {
        // Without a protocol the browser would take "host:port" for one.
        return new URL(configured.includes('//') ? configured : `//${configured}`, pageUrl);
    }
    catch {
        console.error(`[online] "${configured}" is not the address of a server`);
        return undefined;
    }
}
