import { getLocale, type Locale } from './languages';
/** For the time before the tables are loaded, and for a start on which they cannot be loaded. The tables have them as well. */
export const earlyTexts = {
    'TS:LoadingStart': { 'zh-CN': '正在启动……', 'en-US': 'Starting...', 'es-ES': 'Iniciando…' },
    'TS:PageTitle': { 'zh-CN': 'ts-redalert2 · 红色警戒 2 网页版', 'en-US': 'ts-redalert2 · Red Alert 2 in the Browser', 'es-ES': 'ts-redalert2 · Red Alert 2 en el navegador' },
    'TS:StartFailedTitle': { 'zh-CN': '启动失败', 'en-US': 'Start Failed', 'es-ES': 'Error al iniciar' },
    'TS:StartFailed': { 'zh-CN': '游戏没有启动成功。请检查网络连接，然后重新加载页面。', 'en-US': 'The game could not start. Check the connection, then reload the page.', 'es-ES': 'El juego no pudo iniciarse. Comprueba la conexión y recarga la página.' },
    'TS:ReloadPage': { 'zh-CN': '重新加载', 'en-US': 'Reload', 'es-ES': 'Recargar' },
} satisfies Record<string, Record<Locale, string>>;
export function getEarlyText(key: keyof typeof earlyTexts): string {
    return earlyTexts[key][getLocale()];
}
