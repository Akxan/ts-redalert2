import { getLocale } from './languages';
/**
 * Whoever plays in the language of his browser reads dates as in his own country: 6/7/2026 is June in America and July in
 * Great Britain.
 */
function getDateLocale(): string {
    const [language] = getLocale().split('-');
    return globalThis.navigator?.languages?.find((own) => own.split('-')[0] === language) ?? getLocale();
}
/** Dates, numbers and the order of names as the chosen language writes them. */
export function formatDateTime(time: Date | number | string): string {
    return new Date(time).toLocaleString(getDateLocale());
}
export function formatDate(time: Date | number | string): string {
    return new Date(time).toLocaleDateString(getDateLocale(), { dateStyle: 'medium' });
}
export function formatTime(time: Date | number | string): string {
    return new Date(time).toLocaleTimeString(getDateLocale(), { timeStyle: 'short' });
}
/** Day, month, hour and minute, for lists of what happened lately. */
export function formatRecent(time: Date | number | string): string {
    return new Date(time).toLocaleString(getDateLocale(), { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}
/** The same with the year, for lists of what is older. */
export function formatMoment(time: Date | number | string): string {
    return new Date(time).toLocaleString(getDateLocale(), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}
/** The day and the time in few letters, for the narrow place beside a photo. */
export function formatBrief(time: Date | number | string): string {
    return new Date(time).toLocaleString(getDateLocale(), { dateStyle: 'short', timeStyle: 'short' });
}
export function formatDecimal(value: number, digits: number): string {
    return value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
/** The value beside its slider: `4.5` or `4,5`. */
export function formatValue(value: number | string): string {
    return Number(value).toLocaleString(getLocale(), { maximumFractionDigits: 1, useGrouping: false });
}
/** For lists on the screen only. What has to be the same on all computers must not depend on the language. */
export function compareTexts(a: string, b: string): number {
    return a.localeCompare(b, getLocale());
}
/** A name in front of its value: `Map: ` or `地图：`. */
export function formatLabel(name: string): string {
    return getLocale() === 'zh-CN' ? `${name}：` : `${name}: `;
}
