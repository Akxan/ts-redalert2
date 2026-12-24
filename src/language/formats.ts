import { getLocale } from './languages';
/** Dates, numbers and the order of names as the chosen language writes them. */
export function formatDateTime(time: Date | number | string): string {
    return new Date(time).toLocaleString(getLocale());
}
export function formatDate(time: Date | number | string): string {
    return new Date(time).toLocaleDateString(getLocale(), { dateStyle: 'medium' });
}
export function formatTime(time: Date | number | string): string {
    return new Date(time).toLocaleTimeString(getLocale(), { timeStyle: 'short' });
}
/** Day, month, hour and minute, for lists of what happened lately. */
export function formatRecent(time: Date | number | string): string {
    return new Date(time).toLocaleString(getLocale(), { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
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
