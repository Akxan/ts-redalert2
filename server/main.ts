import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameServer } from './GameServer';
import { Log } from './Log';
import { readSettings } from './Settings';

const log = new Log();

try {
    const here = dirname(fileURLToPath(import.meta.url));
    const server = await GameServer.start(readSettings(process.env, join(here, '../dist')), log);
    const stop = (): void => {
        server.stop().then(() => process.exit(0), () => process.exit(1));
    };
    process.once('SIGTERM', stop);
    process.once('SIGINT', stop);
}
catch (error) {
    log.error('server.failed', error);
    process.exit(1);
}
