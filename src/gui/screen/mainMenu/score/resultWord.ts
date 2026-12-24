import type { LetterTone } from '@/gui/shell/parts/letters';
import { WolGameReportResult } from '@/network/WolGameReport';
export interface ResultWord {
    /** Key of the text. */
    text: string;
    tone: LetterTone;
}
/** How a match has ended: over the battle and on the page after it. Without a decision it is only over. */
export function resultWord(result: WolGameReportResult | undefined): ResultWord {
    switch (result) {
        case WolGameReportResult.Win:
            return { text: 'GUI:GameResultVictory', tone: 'gold' };
        case WolGameReportResult.Loss:
            return { text: 'GUI:GameResultDefeat', tone: 'red' };
        case WolGameReportResult.Draw:
            return { text: 'GUI:GameResultDraw', tone: 'plain' };
        default:
            return { text: 'TS:ScoreFinished', tone: 'plain' };
    }
}
