export interface SplashStatus {
    text: string;
    percent?: number;
}
const BRACKETED_PERCENT = /\s*[（(]\s*\d{1,3}(?:\.\d+)?\s*%\s*[)）]/;
const PERCENT = /(\d{1,3})(?:\.\d+)?\s*%/;
/** Splits a loading message such as `Importing "ra2.mix"... (47%)` into its text and the value for the progress bar. */
export function parseSplashStatus(status: string): SplashStatus {
    const match = PERCENT.exec(status);
    if (!match) {
        return { text: status };
    }
    return {
        text: status.replace(BRACKETED_PERCENT, ''),
        percent: Math.min(100, Number(match[1])),
    };
}
