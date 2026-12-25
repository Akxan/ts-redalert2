// Texts that stand in the code itself instead of the tables: everything with Chinese letters, and English sentences on their
// way to the player (JSX, tooltips, dialogs, messages, lists of errors), raw messages of exceptions, and the HTML pages.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { looksLikeKey } from './code.mjs';

const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;
/** Words between spaces, no code: at least one letter pair, not a class name, path, colour or number. */
const SENTENCE = /^(?=.*[A-Za-z]{2})(?!.*(=>|[{}<>;]|::|\bfunction\b))[A-Z0-9“"'(%$][\w ,.!?:'’"“”()/%$&+…–—[\]-]*$/;
const SEEN_BY_PLAYERS = /^(label|title|tooltip|text|message|placeholder|description|caption|heading|hint|note|reason|alt|aria-label|aria-description|data-r-tooltip|loadingText|subtitle|playerName)$/;
const SHOWN_CALLS = /^(alert|confirm|prompt|show|addSystemMessage|addUiFeedbackMessage|appendSystemMessage|addNote|addMessage|updateText|fillText|strokeText|toast|notify|make|text|set\w*(Tooltip|Text|Title|Error|Message|Status|Notice))$/;
/** Called so all over the engine: one word handed to them is mostly an identifier. */
const COMMON_CALLS = /^(show|make|text|notify|set\w*(Error|Message|Status|Notice))$/;
const SHOWN_FIELDS = /^(textContent|innerText|innerHTML|title|placeholder|alt|ariaLabel|label|tooltip|text|message|_?name)$/;
/** Lists of sentences that a dialog shows later. */
const SHOWN_LISTS = /^(errors|violations|problems|warnings)$/;
const LOG_CALLS = /^(log|warn|error|info|debug|trace|assert|group|time|timeEnd|mark|measure)$/;

/** The words of a text without marks of HTML; values that are filled in count as a number. */
const wordsOf = (text) => text.replace(/<[^>]*>|&\w+;/g, ' ').replace(/\{[^}]*\}/g, '0').trim();

export function hardTexts({ ts, files, reached, relative, placeOf, eachNode, lastName }) {
    const found = [], K = ts.SyntaxKind;
    const above = (node, test) => ts.findAncestor(node.parent, (at) => ts.isFunctionLike(at) ? 'quit' : test(at));
    const isLogged = (node) => !!above(node, (at) => ts.isCallExpression(at) && ts.isPropertyAccessExpression(at.expression) && LOG_CALLS.test(at.expression.name.text) && /console|logger|log/i.test(at.expression.expression.getText()));
    const isThrown = (node) => !!above(node, (at) => ts.isNewExpression(at) && /Error$/.test(lastName(at.expression)));
    /** `strings.get('X') || 'Text'`: the tables always answer, so nobody ever sees the text. */
    const isFallback = (node) => ts.isBinaryExpression(node.parent) && node.parent.right === node && [K.BarBarToken, K.QuestionQuestionToken].includes(node.parent.operatorToken.kind)
        && /\bstrings\??\.get\(/.test(node.parent.left.getText());
    const goesToPlayer = (node, text) => {
        const at = node.parent;
        if ((ts.isPropertyAssignment(at) || ts.isJsxAttribute(at) || ts.isPropertyDeclaration(at)) && at.initializer === node) {
            const name = at.name.getText().replace(/['"]/g, '');
            // A name of one word is mostly an identifier of something.
            return SEEN_BY_PLAYERS.test(name) || (name === 'name' && / /.test(text));
        }
        if (ts.isJsxExpression(at)) {
            return ts.isJsxAttribute(at.parent) ? SEEN_BY_PLAYERS.test(at.parent.name.getText()) : true;
        }
        if (ts.isCallExpression(at) && at.arguments.includes(node)) {
            const isAdded = lastName(at.expression) === 'push' && ts.isPropertyAccessExpression(at.expression) && SHOWN_LISTS.test(lastName(at.expression.expression));
            return isAdded || (SHOWN_CALLS.test(lastName(at.expression)) && (!COMMON_CALLS.test(lastName(at.expression)) || / /.test(text)));
        }
        if (ts.isArrayLiteralExpression(at) && ts.isPropertyAssignment(at.parent)) {
            return SHOWN_LISTS.test(at.parent.name.getText());
        }
        if (ts.isBinaryExpression(at) && at.operatorToken.kind === K.EqualsToken && at.right === node && ts.isPropertyAccessExpression(at.left)) {
            return SHOWN_FIELDS.test(at.left.name.text) && (!/name$/.test(at.left.name.text) || / /.test(text));
        }
        if (ts.isConditionalExpression(at) || (ts.isBinaryExpression(at) && [K.BarBarToken, K.QuestionQuestionToken, K.PlusToken].includes(at.operatorToken.kind)) || ts.isParenthesizedExpression(at)) {
            return goesToPlayer(at, text);
        }
        return false;
    };
    for (const file of files) {
        const name = relative(file), isTool = name.startsWith('src/tools/');
        eachNode(file, (node) => {
            let text;
            if (ts.isStringLiteralLike(node)) {
                text = node.text;
            }
            else if (ts.isTemplateExpression(node)) {
                text = node.head.text + node.templateSpans.map((span) => `{${span.expression.getText().replace(/\s+/g, ' ').slice(0, 30)}}${span.literal.text}`).join('');
            }
            else if (ts.isJsxText(node)) {
                text = node.text.replace(/\s+/g, ' ').trim();
            }
            if (!text?.trim() || ts.isImportDeclaration(node.parent) || ts.isLiteralTypeNode(node.parent) || looksLikeKey(text) || isFallback(node)) {
                return;
            }
            const words = wordsOf(text), isHan = HAN.test(text), thrown = isThrown(node);
            const isShown = ts.isJsxText(node) ? /[A-Za-z]{2}/.test(words) : goesToPlayer(node, words) && SENTENCE.test(words);
            if (isHan || isShown || (thrown && SENTENCE.test(words) && / /.test(words))) {
                found.push({ place: placeOf(node), text, script: isHan ? 'han' : 'latin', isTool, isReached: reached.has(file), isLogged: isLogged(node), isThrown: thrown });
            }
        });
    }
    return found;
}
/** Places where the message of an exception is shown as it is: written by us in English or by the browser in its own language. */
export function rawErrors({ ts, files, reached, relative, placeOf, eachNode, lastName }) {
    const found = [];
    const isShown = (node) => {
        for (let at = node.parent, below = node; at && !ts.isStatement(at); below = at, at = at.parent) {
            if (ts.isCallExpression(at) && at.arguments.includes(below)) {
                return /^set\w*(Error|Text|Message)|^(alert|show|prompt|confirm)$/.test(lastName(at.expression));
            }
            if (ts.isJsxExpression(at)) {
                return true;
            }
            if (ts.isNewExpression(at) || ts.isFunctionLike(at)) {
                return false;
            }
        }
        // `describeError(...)` gives a text to whoever asks.
        const fn = ts.findAncestor(node, ts.isFunctionLike);
        return !!ts.findAncestor(node, ts.isReturnStatement) && /describe|text|message/i.test(fn?.name?.getText() ?? '');
    };
    for (const file of files.filter((entry) => !relative(entry).startsWith('src/tools/'))) {
        eachNode(file, (node) => {
            if (ts.isPropertyAccessExpression(node) && node.name.text === 'message' && /err|^e$|cause/i.test(node.expression.getText()) && isShown(node)) {
                found.push({ place: placeOf(node), text: node.getText(), isReached: reached.has(file) });
            }
        });
    }
    return found;
}
/** Titles, descriptions and sentences of the HTML pages. */
export function pageTexts(root) {
    const pages = ['index.html', ...existsSync(path.join(root, 'public')) ? readdirSync(path.join(root, 'public')).filter((name) => name.endsWith('.html')).map((name) => `public/${name}`) : []];
    return pages.flatMap((page) => {
        // What stands inside of scripts and styles is left out, the lines keep their numbers.
        const html = readFileSync(path.join(root, page), 'utf8').replace(/<(script|style)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, (part) => part.replace(/[^\n]/g, ''));
        return html.split('\n').flatMap((line, index) => {
            const described = [.../<meta (?:name|property)="(?:description|og:title|og:description)" content="([^"]*)"/g[Symbol.matchAll](line)].map(([, text]) => text);
            return [...described, wordsOf(line)].filter((text) => HAN.test(text) || /[A-Za-z]{2}/.test(text)).map((text) => ({ place: `${page}:${index + 1}`, text, isReached: true }));
        });
    });
}
