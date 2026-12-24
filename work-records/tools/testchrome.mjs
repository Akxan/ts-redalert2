import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.HOME + '/ts-redalert2-work/game/package.json')('playwright-core');
const start = Date.now();
const browser = await chromium.launch({ executablePath: process.env.HOME + '/ts-redalert2-work/tools/TestChrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage(); await page.setContent('<canvas id=c></canvas>');
console.log(browser.version(), await page.evaluate(() => { const gl = document.getElementById('c').getContext('webgl2'); const e = gl?.getExtension('WEBGL_debug_renderer_info'); return gl ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'no webgl'; }), Date.now() - start, 'ms');
await browser.close();
