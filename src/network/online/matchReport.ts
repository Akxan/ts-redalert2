import type { Game } from '@/game/Game';
import { CHECKSUM_PARTS, type Checksum } from './matchMessages';
import type { MatchSession, MatchSplit } from './MatchSession';

export interface MatchReport {
    gameId: string;
    engineVersion: string;
    modHash: string;
    writtenBy: string;
    split: {
        turn: number;
        tick: number;
        /** Per player the parts of the state in which he differs from the majority. */
        differences: Record<string, string[]>;
    };
    /** All checksums of this computer, so that two reports show the first turn that was different. */
    checksums: Record<number, Checksum>;
    /** The state when the report was written, some seconds later than the split. */
    state: unknown;
}

/** What helps to find the cause when two computers calculated different things; the reports of two players belong together. */
export function createMatchReport(
    game: Game, session: MatchSession, split: MatchSplit, checksums: ReadonlyMap<number, Checksum>, engineVersion: string, modHash: string,
): MatchReport {
    const { gameId, gameOpts, localSlot } = session.descriptor;
    const name = (slot: number) => gameOpts.humanPlayers[slot]?.name ?? String(slot);
    return {
        gameId,
        engineVersion,
        modHash,
        writtenBy: name(localSlot),
        split: {
            turn: split.turn,
            tick: split.turn * session.timing.ticksPerTurn,
            differences: Object.fromEntries(findDifferences(split).map(({ slot, parts }) => [name(slot), parts])),
        },
        checksums: Object.fromEntries(checksums),
        state: game.debugGetState(),
    };
}

/** Players who differ from what most computers calculated, and the parts of the state in which they do. */
export function findDifferences({ reports }: MatchSplit): { slot: number; parts: string[] }[] {
    const usual = CHECKSUM_PARTS.map((_, part) => mostFrequent(reports.map(({ checksum }) => checksum[part])));
    return reports
        .map(({ slot, checksum }) => ({ slot, parts: CHECKSUM_PARTS.filter((_, part) => checksum[part] !== usual[part]) as string[] }))
        .filter(({ parts }) => parts.length > 0);
}

function mostFrequent(values: (number | undefined)[]): number | undefined {
    const count = (value: number | undefined) => values.filter((other) => other === value).length;
    return [...values].sort((a, b) => count(b) - count(a))[0];
}
