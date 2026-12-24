// The factors the game applies to models that are not built to the scale of life yet, read from its own table.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const ROOT = new URL('../../../', import.meta.url), typescript = createRequire(new URL('package.json', ROOT))('typescript');
const source = readFileSync(new URL('src/engine/view3d/things/proportions.ts', ROOT), 'utf8').replace(/^import .*$/m, 'const Coords = { LEPTONS_PER_TILE: 256 };');
const code = typescript.transpile(source, { target: 'es2022', module: 'es2022' });
const { findPersonScale, findVehicleScale, findAircraftScale } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);

// How much larger or smaller than it is built the game draws a model that stands on the ground.
export function sizeOf(name, def) {
    const { kind, real } = def, model = { name, def };
    if (real) return 1;
    if (kind === 'person' || kind === 'animal') return findPersonScale(model);
    if (kind === 'vehicle' || kind === 'ship') return findVehicleScale(model);
    return kind === 'aircraft' ? findAircraftScale(model, 0) : 1;
}
