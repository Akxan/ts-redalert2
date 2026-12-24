import { getLocale, type Locale } from './languages';
/** For the time before the tables are loaded, and for a start on which they cannot be loaded. The tables have them as well. */
export const earlyTexts = {
    'TS:LoadingStart': { 'zh-CN': '正在启动……', 'en-US': 'Starting...', 'es-ES': 'Iniciando…' },
    'TS:PageTitle': { 'zh-CN': 'ts-redalert2 · 红色警戒 2 网页版', 'en-US': 'ts-redalert2 · Red Alert 2 in the Browser', 'es-ES': 'ts-redalert2 · Red Alert 2 en el navegador' },
    'TS:ShellName': { 'zh-CN': '红色警戒 2', 'en-US': 'Red Alert 2', 'es-ES': 'Red Alert 2' },
    'TS:StartFailed': { 'zh-CN': '游戏没有启动成功。\n\n请检查网络连接，然后重试。', 'en-US': 'The game could not start.\n\nCheck the connection, then try again.', 'es-ES': 'El juego no ha podido iniciarse.\n\nComprueba la conexión e inténtalo de nuevo.' },
    'TS:TryAgain': { 'zh-CN': '重试', 'en-US': 'Try Again', 'es-ES': 'Reintentar' },
    'TS:ErrorDetails': { 'zh-CN': '技术信息', 'en-US': 'Technical Details', 'es-ES': 'Detalles técnicos' },
} satisfies Record<string, Record<Locale, string>>;
export function getEarlyText(key: keyof typeof earlyTexts): string {
    return earlyTexts[key][getLocale()];
}
