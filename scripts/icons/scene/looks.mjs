/** Times of day and weather. A recipe takes one and changes what it needs: `{ ...LOOKS.day, clouds: … }`. */
const CUMULUS = { tones: ['#8fa8cc', '#b9cbe2', '#e4ebf0', '#fffaf0'], count: 7, from: -26, to: 26, low: 1.5, high: 10, size: 4.4 };
const HILLS = [
    { height: 4.6, scale: 0.09, lit: '#8fb4cc', shade: '#7298ba' },
    { height: 2.6, scale: 0.13, lit: '#7ea672', shade: '#5d8a68' },
];
const PEAKS = [
    { kind: 'peaks', height: 9, scale: 0.13, lit: '#a9bfd6', shade: '#7d98bd', cap: '#f6f8f8' },
    { height: 2.4, scale: 0.16, lit: '#76a06c', shade: '#568264' },
];

export const LOOKS = {
    day: {
        low: '#d3e9f0', middle: '#7cbbe8', top: '#2f78cc', fill: '#6fa4e4', ground: '#6a8a3e', ambient: 0.95, band: [4, 15],
        sun: { side: -52, up: 42, color: '#fff0cc', power: 2.9 }, rim: { side: 150, up: 28, color: '#d8ecff', power: 0.9 },
        clouds: CUMULUS, ranges: HILLS,
        haze: { color: '#b4d4de', from: 3, to: 26, most: 0.75 },
    },
    morning: {
        low: '#ffedc4', middle: '#f6cf9c', top: '#6fa6d4', fill: '#90a4d4', ground: '#7a8440', ambient: 0.95, band: [4, 17],
        sun: { side: -62, up: 30, color: '#ffe0a4', power: 3 }, rim: { side: 140, up: 24, color: '#ffe0b0', power: 1.1 },
        clouds: { ...CUMULUS, tones: ['#b88aa0', '#e0aa98', '#ffd8ac', '#fff4d8'] },
        ranges: [{ height: 5, scale: 0.09, lit: '#c8a8b4', shade: '#a890b0' }, { height: 2.4, scale: 0.14, lit: '#a8a874', shade: '#84906c' }],
        haze: { color: '#eed4a8', from: 3, to: 24, most: 0.75 },
    },
    sunset: {
        low: '#ffcf70', middle: '#f4804c', top: '#5a3a86', fill: '#7a74c0', ground: '#6a5a48', ambient: 0.95, band: [4, 15],
        sun: { side: -58, up: 30, color: '#ffdcae', power: 2.7 }, rim: { side: 165, up: 18, color: '#ff9a4a', power: 1.9 },
        clouds: { ...CUMULUS, tones: ['#6a3a70', '#b04c60', '#f48858', '#ffdc90'], count: 8 },
        ranges: [{ kind: 'peaks', height: 6.5, scale: 0.15, lit: '#a8587c', shade: '#74407a' }, { height: 2.6, scale: 0.15, lit: '#7c4a68', shade: '#5a3860' }],
        haze: { color: '#dc9070', from: 3, to: 24, most: 0.72 },
    },
    dusk: {
        low: '#f4b8a0', middle: '#9a7ac4', top: '#2c3488', fill: '#7a80d8', ground: '#5a6058', ambient: 1,
        band: [4, 15], stars: 0.1,
        sun: { side: -50, up: 38, color: '#ffe4cc', power: 2.2 }, rim: { side: 155, up: 22, color: '#ff9ac0', power: 1.4 },
        clouds: { ...CUMULUS, tones: ['#4c4290', '#8464a8', '#cc8cac', '#ffccb0'] },
        ranges: [{ kind: 'peaks', height: 6.5, scale: 0.15, lit: '#7a62a4', shade: '#5a4a90' }, { height: 2.4, scale: 0.15, lit: '#54568a', shade: '#40447a' }],
        haze: { color: '#9a84b8', from: 3, to: 22, most: 0.72 },
    },
    night: {
        low: '#4a76a4', middle: '#204488', top: '#0b1848', fill: '#3c64b8', ground: '#2c3c40', ambient: 1.35, band: [4, 15],
        sun: { side: -52, up: 44, color: '#d4e2ff', power: 1.7 }, rim: { side: 150, up: 28, color: '#8cb8ff', power: 1.3 },
        stars: 0.22,
        clouds: { ...CUMULUS, tones: ['#182c64', '#284484', '#4468a8', '#7ca4d4'], count: 5 },
        ranges: [{ kind: 'peaks', height: 6.5, scale: 0.15, lit: '#2c4a84', shade: '#1f3870' }, { height: 2.4, scale: 0.15, lit: '#1c3458', shade: '#142848' }],
        haze: { color: '#30548c', from: 3, to: 20, most: 0.78 },
    },
    storm: {
        low: '#93a2aa', middle: '#50627c', top: '#1e2844', fill: '#7088b0', ground: '#46503e', ambient: 1.1, band: [4, 15],
        sun: { side: -48, up: 46, color: '#e8eef6', power: 1.9 }, rim: { side: 150, up: 26, color: '#b8d0ff', power: 1.3 },
        clouds: { ...CUMULUS, tones: ['#1e2840', '#364464', '#5a6c88', '#8c9eb0'], count: 9, size: 6.4, low: 2, high: 12 },
        ranges: [{ kind: 'peaks', height: 6.5, scale: 0.15, lit: '#54687c', shade: '#40546c' }, { height: 2.4, scale: 0.15, lit: '#44584e', shade: '#344840' }],
        haze: { color: '#74868e', from: 3, to: 20, most: 0.76 },
    },
    snow: {
        low: '#f0f5f6', middle: '#b8d8ee', top: '#5f98d4', fill: '#84aee4', ground: '#c8d8e8', ambient: 0.95, band: [4, 15],
        sun: { side: -55, up: 36, color: '#fff2dc', power: 2.4 }, rim: { side: 150, up: 25, color: '#dcecff', power: 0.8 },
        clouds: { ...CUMULUS, tones: ['#9cb4d0', '#c4d6e8', '#e8f0f6', '#ffffff'] },
        ranges: [{ ...PEAKS[0], height: 10 }, { height: 2.6, scale: 1.1, kind: 'trees', lit: '#5c8088', shade: '#40626e' }],
        haze: { color: '#d8e6f0', from: 3, to: 22, most: 0.8 },
    },
    desert: {
        low: '#fff0c8', middle: '#f0d8a4', top: '#5a9ed0', fill: '#8aa4d0', ground: '#b48c54', ambient: 0.95, band: [4, 17],
        sun: { side: -50, up: 44, color: '#fff2cc', power: 2.9 }, rim: { side: 150, up: 26, color: '#ffe8c0', power: 0.8 },
        clouds: { ...CUMULUS, tones: ['#d8b498', '#ecd0ac', '#faeacc', '#fffaec'], count: 4 },
        ranges: [{ kind: 'mesa', height: 6, scale: 0.11, lit: '#e0b484', shade: '#c0906c' }, { height: 2.2, scale: 0.12, lit: '#d0a068', shade: '#b0845c' }],
        haze: { color: '#f0dcb0', from: 3, to: 24, most: 0.8 },
    },
};
export { CUMULUS };
