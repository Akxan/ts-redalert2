import { networkInterfaces } from 'node:os';
import type { Plugin } from 'vite';
import { DESK_PATH, isFromHere, RoomDesk } from '../server/RoomDesk';

/** While one develops, the computer that serves the page is the desk for rooms in the local network as well. */
export function roomDesk(): Plugin {
    return {
        name: 'room-desk',
        apply: 'serve',
        configureServer({ middlewares, config: { server } }) {
            const home = Object.values(networkInterfaces()).flat().find((place) => place?.family === 'IPv4' && !place.internal)?.address;
            const isOpen = server.host === true || server.host === '0.0.0.0';
            const desk = new RoomDesk(undefined, undefined, { home, page: isOpen && home ? `${server.https ? 'https' : 'http'}://${home}:${server.port}/` : undefined });
            middlewares.use(DESK_PATH, (request, response) => {
                if (isFromHere(request.headers)) {
                    desk.handle(request, response, request.socket.remoteAddress ?? '');
                }
                else {
                    response.writeHead(403).end();
                }
            });
        },
    };
}
