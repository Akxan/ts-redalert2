// Lets a script use the classes of the game as they are: node takes the types off on the way, `@/` leads to src.
import { existsSync, readFileSync, statSync } from 'node:fs';
import * as nodeModule from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ENDINGS = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'];
let isReady = false;

function findSource(base) {
    // Some imports name the finished file (`x.js`) although only the source exists.
    const bases = [base, base.replace(/\.js$/, '')];
    return bases.flatMap((name) => ENDINGS.map((ending) => name + ending)).find((file) => existsSync(file) && statSync(file).isFile());
}
function prepare(root) {
    // Bun does all of this by itself, and has no such hooks.
    if (isReady || process.versions.bun) {
        return;
    }
    isReady = true;
    const ts = nodeModule.createRequire(path.join(root, 'package.json'))('typescript');
    const src = path.join(root, 'src');
    nodeModule.registerHooks({
        resolve(name, context, next) {
            const isOurs = context.parentURL?.startsWith('file:') && fileURLToPath(context.parentURL).startsWith(src);
            const base = name.startsWith('@/') ? path.join(src, name.slice(2))
                : isOurs && name.startsWith('.') ? path.resolve(path.dirname(fileURLToPath(context.parentURL)), name) : undefined;
            const file = base && findSource(base);
            return file ? { url: pathToFileURL(file).href, shortCircuit: true } : next(name, context);
        },
        load(url, context, next) {
            if (!/\.tsx?$/.test(url)) {
                return next(url, context);
            }
            const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
                compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, useDefineForClassFields: true },
            });
            return { format: 'module', source: outputText, shortCircuit: true };
        },
    });
}
/** `load('data/IniFile')` gives the module of the game; what it writes to the console while it works is left out. */
export function openEngine(root) {
    prepare(root);
    return async (name) => import(pathToFileURL(findSource(path.join(root, 'src', name))).href);
}
/** Runs `work` without the console output of the game. */
export async function silently(work) {
    const { log, warn, info, debug } = console;
    Object.assign(console, { log() { }, warn() { }, info() { }, debug() { } });
    try {
        return await work();
    }
    finally {
        Object.assign(console, { log, warn, info, debug });
    }
}
