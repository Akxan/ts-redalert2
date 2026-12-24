import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'bun:test';

const root = path.resolve(import.meta.dir, '../../..');
const css = readFileSync(path.join(root, 'public/css/pixel-theme.css'), 'utf8') + readFileSync(path.join(root, 'public/res/fonts/fonts.css'), 'utf8');

/** The faces that promise a letter, as the browser reads the style sheets. */
function facesWith(letter: string): string[] {
    const code = letter.codePointAt(0)!;
    return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, face]) => face).filter((face) => {
        const ranges = /unicode-range:([^;]*);/.exec(face)![1].split(',').map((range) => range.trim().slice(2).split('-').map((end) => parseInt(end, 16)));
        return ranges.some(([from, to = from]) => code >= from && code <= to);
    }).map((face) => `${/font-family:\s*["']([^"']*)/.exec(face)![1]} ${/font-weight:\s*([^;]*);/.exec(face)![1]}`);
}

test('every face of the interface has the letters of Spanish', () => {
    for (const letter of 'ñáéíóúüÑÁÉÍÓÚÜ¿¡«»…') {
        expect(facesWith(letter), letter).toEqual(['Field Console 100 900', 'Field Console Text 100 900', 'Fira Sans Condensed 500', 'Fira Sans Condensed 600', 'Fira Sans Condensed 700']);
    }
});

test('the files of the Latin faces are fonts and no error pages', () => {
    const files = [...css.matchAll(/url\(([^)]*woff2)\)[^}]*U\+(?:20-7E|0000-00FF)/g)].map(([, file]) => path.basename(file));
    expect(files.length).toBe(5);
    files.forEach((file) => expect(readFileSync(path.join(root, 'public/res/fonts', file)).toString('latin1', 0, 4), file).toBe('wOF2'));
});
