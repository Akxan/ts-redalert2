import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { compressedCopies } from './build/compressedCopies';
import { earlyFiles } from './build/earlyFiles';
import { leftOut } from './build/leftOut';
import { packFiles } from './build/packFiles';
import { programParts } from './build/programParts';
import { roomDesk } from './build/roomDesk';
import { version } from './src/version';
const devPort = 4000;
const manualHttpsConfig = fs.existsSync('./certs/server.key') && fs.existsSync('./certs/server.crt')
    ? { key: fs.readFileSync('./certs/server.key'), cert: fs.readFileSync('./certs/server.crt') }
    : undefined;
const sourceFile = (name: string): string => fileURLToPath(new URL(`./src/${name}`, import.meta.url));
/** The same sources give the same value on every computer: players of a match compare it. */
function computeBuildId(): string {
    const root = fileURLToPath(new URL('./src', import.meta.url));
    const hash = createHash('sha256');
    fs.readdirSync(root, { recursive: true, encoding: 'utf8' })
        .map((file) => file.replaceAll('\\', '/'))
        .filter((file) => /\.tsx?$/.test(file) && !file.startsWith('test/'))
        .sort()
        .forEach((file) => hash.update(file).update(fs.readFileSync(path.join(root, file), 'utf8').replaceAll('\r\n', '\n')));
    return hash.digest('hex').slice(0, 12);
}
export default defineConfig({
    define: {
        'import.meta.env.VITE_BUILD_ID': JSON.stringify(computeBuildId()),
    },
    plugins: [
        react(),
        ...(manualHttpsConfig ? [] : [basicSsl()]),
        earlyFiles([
            { url: '/config.ini' },
            { url: '/general.csf' },
            { url: `/res/locale/zh-CN.json?v=${version}` },
            { url: `/res/ra2cd.mix?v=${version}`, canWait: true },
        ]),
        packFiles(['res/models']),
        // Texts of the original game, only for the tests.
        leftOut(['ini.mix']),
        compressedCopies(),
        roomDesk(),
    ],
    server: {
        host: '0.0.0.0',
        port: devPort,
        strictPort: true,
        https: manualHttpsConfig ?? {},
        headers: {
            'Cross-Origin-Embedder-Policy': 'require-corp',
            'Cross-Origin-Opener-Policy': 'same-origin',
        },
        fs: {
            allow: ['..']
        }
    },
    preview: {
        host: '0.0.0.0',
        port: devPort,
        strictPort: true,
    },
    resolve: {
        alias: {
            '@': '/src'
        }
    },
    optimizeDeps: {
        exclude: ['7z-wasm', '@ffmpeg/ffmpeg'],
        include: []
    },
    worker: {
        format: 'es'
    },
    build: {
        rolldownOptions: {
            output: {
                // Rolldown 1.0.0-rc.10 breaks off when letters of Chinese follow a short hash too closely in a file.
                entryFileNames: 'assets/[name]-[hash:21].js',
                chunkFileNames: 'assets/[name]-[hash:21].js',
                codeSplitting: {
                    groups: programParts({ menu: sourceFile('main.tsx'), match: sourceFile('gui/matchCode.ts') }),
                },
            },
        },
        // Vite would only ask for Chrome 111 and Firefox 114. Windows 7 stays at Chrome 109, a Mac from 2012 at Safari 15.6.
        target: ['chrome94', 'edge94', 'firefox100', 'safari15.4']
    },
    assetsInclude: ['**/*.wasm']
});
