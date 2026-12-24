import { describe, expect, test } from 'bun:test';
import { LAMP_INDEX } from '@/engine/view3d/model/MasterPalette';
import { ModelLibrary } from '@/engine/view3d/model/ModelLibrary';
import { Site } from '@/engine/view3d/things/site/Site';
import { continuePlan, createPlan, findHeight, findSide } from '@/engine/view3d/things/site/SitePlan';
import { addPainted, FINISHED } from '../view3d/finishedPacks';
import { createFigure, PieceList } from './siteFixture';

/** The sources of the models, most of them with one pack for each. */
const FAMILIES = [...new Set(FINISHED.map(({ family }) => family))];

// A new model has to be put up in a sensible order without anybody helping it. What does not is found here.
describe.skipIf(!FAMILIES.length)('every building of the packs', () => {
    for (const source of FAMILIES) {
        test(source, () => {
            const library = new ModelLibrary(), indexes = FINISHED.filter(({ family }) => family === source).map(({ name }) => addPainted(library, name));
            const names = indexes.flatMap(({ models }) => Object.keys(models).filter((name) => models[name].kind === 'building'));
            for (const name of names) {
                const model = library.get(name)!, { parts: defs } = model.def, figure = createFigure(model), pieces = new PieceList();
                const plan = createPlan(model, findSide(name, 'soviet'), /YARD/.test(name)), faults: string[] = [];
                while (!continuePlan(plan, 50, () => performance.now()));
                const site = new Site(figure, plan, pieces, { hasScaffold: true, hasBlocks: true });
                const { parts, frame, scaffold, loads } = plan, isEmpty = (i: number) => parts[i].box.x1 < parts[i].box.x0;
                parts.forEach((part, i) => {
                    if (part.role === 'late' || isEmpty(i)) {
                        return;
                    }
                    if (!(part.begin >= 0 && part.end > part.begin && part.end <= 0.985)) {
                        faults.push(`${defs[i].name} (${part.role}) comes from ${part.begin} to ${part.end}`);
                    }
                    if (findHeight(part, 1) !== 0 || part.role === 'set' && part.lower < part.begin) {
                        faults.push(`${defs[i].name} hangs in the air`);
                    }
                });
                loads.forEach((load, i) => i && parts[load].end < parts[loads[i - 1]].end && faults.push(`the crane lets go of ${defs[load].name} too early`));
                for (const { gone, land, leave, y } of [...frame, ...scaffold]) {
                    if (gone > 1 || land > leave || !Number.isFinite(y)) {
                        faults.push('a beam stays');
                        break;
                    }
                }
                if (plan.falls.some(({ blocks }) => blocks.some(({ paint }) => paint >= LAMP_INDEX.window))) {
                    faults.push('a block shines before there is any power');
                }
                // Nothing is left over in the last picture, and something is to be seen in all the others.
                site.advance(1);
                site.show();
                if (pieces.take().length) {
                    faults.push('pieces are left over');
                }
                for (const share of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) {
                    site.advance(share);
                    figure.pose.reset();
                    site.pose();
                    site.show();
                    if (pieces.take().some((piece) => Object.values(piece).some((value) => !Number.isFinite(value)))) {
                        faults.push(`a piece is nowhere at ${share}`);
                    }
                }
                expect({ name, faults }).toEqual({ name, faults: [] });
            }
        }, 120000);
    }
});
