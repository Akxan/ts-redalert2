// What a text is for, read from the place where it is used, and how many letters of Latin script fit there.
const NAMES = new Set(['building', 'infantry', 'vehicle', 'aircraft', 'terrain', 'overlay', 'gunner', 'country', 'super-weapon', 'mode', 'map', 'music']);
const MESSAGE_CALLS = /^(alert|confirm|prompt|show|showMessage|requestConfirm|requestText|emitInfo|addSystemMessage|addUiFeedbackMessage|appendSystemMessage|addNote|addChatMessage|addMessage|toast|notify|updateText|setText|set\w*Message)$/;
const ERROR_CALLS = /^(handle|handleError|Error|fail|reject|showError|handleGameResLoadError|set\w*Error)$/;
const ROOM = { button: 26, title: 36, tooltip: 130, name: 30, message: 160, error: 220 };
/**
 * Painted texts do not wrap: too long ones are cut off, squeezed or run out of their panel. Letters of the mean width
 * (0.43 em in the font of the battlefield) that fit into the pixels the painter gives them.
 */
const PAINTED = [
    { file: /hud\/WeatherBadge/, max: 19 },
    { file: /hud\/LineBadge/, max: 14 },
    { file: /hud\/ControlHints/, key: /hint(hide|show)$/, max: 10 },
    { file: /hud\/ControlHints/, key: /hinttitle$/, max: 24 },
    { file: /hud\/ControlHints/, max: 28 },
    { file: /SuperWeaponTimers|TimerPanel/, max: 21 },
    { key: /^txt_(ready|hold)$/, max: 8 },
    { key: /^txt_primary$/, max: 12 },
    { key: /^ts:result(victory|defeat|watched)$/, max: 16 },
    { key: /^ts:result(line|watchedline)$/, max: 40 },
];
/** Below an icon of the sidebar stand two lines of sixteen letters, broken at a blank. */
const ON_ICON = { max: 32, lines: 2 };

function kindOfUse({ node, origin, kind }, id, ts) {
    if (kind || NAMES.has(origin)) {
        return kind ?? 'name';
    }
    if (/^stt:|:tooltip$|^(txt_|cmnd:).*desc$/.test(id) || /-tooltip$/.test(origin ?? '')) {
        return 'tooltip';
    }
    for (let at = node?.parent, below = node; at && !ts.isFunctionLike(at) && !ts.isBlock(at); below = at, at = at.parent) {
        const name = (ts.isPropertyAssignment(at) || ts.isJsxAttribute(at) || ts.isVariableDeclaration(at)) ? at.name.getText() : undefined;
        if (name) {
            if (/tooltip|^aria-|^desc$|^hint$/i.test(name) || (name === 'title' && ts.isJsxAttribute(at))) {
                return 'tooltip';
            }
            if (/^title|title$|heading/i.test(name)) {
                return 'title';
            }
            if (/label|placeholder/i.test(name)) {
                return 'button';
            }
            if (/error|reason/i.test(name)) {
                return 'error';
            }
            if (/^(text|message|note|tip)$/i.test(name)) {
                return 'message';
            }
        }
        if ((ts.isCallExpression(at) || ts.isNewExpression(at)) && at.expression !== below) {
            const called = at.expression.getText().split('.').at(-1);
            if (ERROR_CALLS.test(called)) {
                return 'error';
            }
            if (MESSAGE_CALLS.test(called)) {
                // The first words are the message, the others stand on the buttons.
                return at.arguments?.[0] === below ? 'message' : 'button';
            }
        }
        if (ts.isJsxElement(at)) {
            const tag = at.openingElement.tagName.getText(), look = at.openingElement.attributes.getText();
            if (/^h\d$/.test(tag) || /title|heading|caption|legend/i.test(look)) {
                return 'title';
            }
            if (/^(button|label|option|th|MenuButton|Button)$/.test(tag) || /label|button/i.test(look)) {
                return 'button';
            }
            if (/^(p|li|dd)$/.test(tag) || /desc|hint|note|text|message/i.test(look)) {
                return 'message';
            }
        }
        if (ts.isBinaryExpression(at) && /\.title$/.test(at.left.getText())) {
            return 'title';
        }
    }
    return undefined;
}
/** Whatever it is called in the code: with a full stop or a comma, or this long, it does not stand on a button. */
const isSentence = ({ zh = '', en = '' }) => /[。，；！？]./.test(zh) || /[。！？]$/.test(zh) || zh.length > 18 || /[a-z)]\.$|[a-z], [a-z]/.test(en.replace(/\.\.\.$/, ''));
/** What the data says goes first, then the first place in the code that tells; long texts are long wherever they stand. */
export function kindOf(entry, text, { ts }) {
    const kinds = [...entry.uses].sort((a, b) => !!b.origin - !!a.origin).map((use) => kindOfUse(use, entry.id, ts)).filter(Boolean);
    const guess = kinds[0] ?? (/^wol:|error|fail/.test(entry.id) ? 'error' : 'button');
    const kind = guess === 'button' && isSentence(text) ? 'message' : guess;
    const isLong = (text.en?.length ?? 0) > 200 || (text.zh?.length ?? 0) > 90;
    return isLong && !['name', 'button'].includes(kind) ? 'long' : kind;
}
/** `{ max, lines }`: letters that fit. Where a text wraps, what stands there today may be longer, then that is the measure. */
export function roomOf(entry, kind, text) {
    const painted = PAINTED.filter(({ file, key }) => (!file || [...entry.where].some((place) => file.test(place))) && (!key || key.test(entry.id)));
    if (painted.length) {
        return { max: Math.min(...painted.map(({ max }) => max)) };
    }
    if (entry.uses.some(({ hasIcon }) => hasIcon)) {
        return ON_ICON;
    }
    return { max: kind === 'long' ? null : Math.max(ROOM[kind], Math.ceil((text.en?.length ?? 0) * 1.4 / 5) * 5) };
}
