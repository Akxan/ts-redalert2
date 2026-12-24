import type { Rolldown } from 'vite';

type Graph = Pick<Rolldown.ChunkingContext, 'getModuleInfo'>;

/**
 * Packs the program into a few files: libraries, everything the menu needs, everything a match adds to that.
 * Left alone, every combination of screens gets files of its own, and a browser has to ask for more than a hundred.
 * @param entries The module each part begins with
 */
export function programParts(entries: { menu: string; match: string }): Rolldown.CodeSplittingGroup[] {
    const parts = new Map<string, string>();
    const claim = (id: string, part: string, graph: Graph): void => {
        if (!parts.has(id)) {
            parts.set(id, part);
            graph.getModuleInfo(id)?.importedIds.forEach((imported) => claim(imported, part, graph));
        }
    };
    const partOf = (id: string, graph: Graph): string | undefined => {
        if (!parts.size) {
            claim(entries.menu, 'menu', graph);
            claim(entries.match, 'match', graph);
        }
        return parts.get(id);
    };
    return [
        { name: (id, graph) => partOf(id, graph) === 'menu' && id.includes('/node_modules/') ? 'libraries' : null, priority: 3 },
        { name: (id, graph) => partOf(id, graph) === 'menu' ? 'menu' : null, priority: 2 },
        { name: (id, graph) => partOf(id, graph) === 'match' ? 'match' : null, priority: 1 },
    ];
}
