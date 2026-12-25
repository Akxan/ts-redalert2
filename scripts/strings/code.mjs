// Text keys the code asks for. Reads the syntax trees of `src` and follows every request (`strings.get(...)`) back to the
// words its key can be made of: constants, tables, properties, parameters, kinds of a type. What cannot be followed is reported.
import { createRequire } from 'node:module';
import path from 'node:path';

const PREFIX = /^(ts|gui|err|stt|name|wol|tip|cmnd|msg|theme|desc|loadmsg|loadbrief|brief|credits|mission|nostr|note|side|tut|map|net|lan):\S/i;
const TXT = /^txt_\w+$/i;
const LIST_CALLS = new Set(['map', 'forEach', 'filter', 'find', 'findIndex', 'some', 'every', 'flatMap', 'sort', 'findLast']);
const SAME_LIST = new Set(['filter', 'sort', 'slice', 'splice', 'reverse', 'concat', 'toSorted', 'toReversed', 'values']);
const ONE_OF_LIST = new Set(['find', 'findLast', 'at', 'pop', 'shift']);
const ANY = { any: true }, VALUE = { value: true };
// A key that needs more than this is not a key somebody wrote down: it is reported instead of followed for ever.
const MAX_DEPTH = 30, MAX_STEPS = 2500, MAX_CALLERS = 300;
// A text that is put into itself doubles with every round. The parts of the longest list of keys give some hundred words.
const MAX_WORDS = 5000, MAX_LENGTH = 200;

export const looksLikeKey = (text) => (PREFIX.test(text) || TXT.test(text)) && !/[:_]$/.test(text);

export function openCode(root) {
    const ts = createRequire(path.join(root, 'package.json'))('typescript');
    const src = path.join(root, 'src') + path.sep;
    const config = ts.getParsedCommandLineOfConfigFile(path.join(root, 'tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: ({ messageText }) => { throw new Error(String(messageText)); } });
    const isTest = (file) => file.startsWith(src + 'test' + path.sep);
    const program = ts.createProgram(config.fileNames.filter((file) => !isTest(file)), { ...config.options, noEmit: true, types: [], incremental: false, tsBuildInfoFile: undefined });
    const checker = program.getTypeChecker();
    const files = program.getSourceFiles().filter((file) => file.fileName.startsWith(src) && !isTest(file.fileName) && !file.isDeclarationFile);
    const relative = (file) => path.relative(root, file.fileName);
    const placeOf = (node) => {
        const file = node.getSourceFile();
        return `${relative(file)}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}`;
    };
    const eachNode = (node, visit) => {
        visit(node);
        ts.forEachChild(node, (child) => eachNode(child, visit));
    };

    // ---- which files the client really loads, beginning with src/main.tsx
    const reached = new Set(), byName = new Map(files.map((file) => [file.fileName, file]));
    const resolve = (name, file) => ts.resolveModuleName(name, file.fileName, config.options, ts.sys).resolvedModule?.resolvedFileName;
    const waiting = [byName.get(src + 'main.tsx')];
    while (waiting.length) {
        const file = waiting.pop();
        if (!file || reached.has(file)) {
            continue;
        }
        reached.add(file);
        for (const { text } of file.imports ?? []) {
            waiting.push(byName.get(resolve(text, file)));
        }
    }

    // ---- lists of everything that gives something a value, by name
    const calls = new Map(), values = new Map(), assignments = new Map(), sets = new Map(), elements = new Map();
    const put = (map, name, entry) => map.get(name)?.push(entry) ?? map.set(name, [entry]);
    const lastName = (node) => ts.isPropertyAccessExpression(node) ? node.name.text : ts.isIdentifier(node) ? node.text : ts.isNonNullExpression(node) ? lastName(node.expression) : node.kind === ts.SyntaxKind.SuperKeyword ? 'super' : '';
    const nameOf = (name) => name && (ts.isIdentifier(name) || ts.isStringLiteralLike(name) || ts.isPrivateIdentifier(name) || ts.isNumericLiteral(name)) ? name.text : undefined;
    for (const file of files) {
        eachNode(file, (node) => {
            if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
                put(calls, lastName(node.expression), node);
                if (ts.isPropertyAccessExpression(node.expression) && ['set', 'push', 'unshift', 'add'].includes(node.expression.name.text)) {
                    put(sets, lastName(node.expression.expression), node);
                }
            }
            else if (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node) || ts.isPropertyDeclaration(node)) {
                put(values, nameOf(node.name), node);
            }
            else if (ts.isJsxAttribute(node)) {
                put(values, node.name.getText(), node);
            }
            else if (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.EqualsToken || node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionEqualsToken)) {
                put(assignments, lastName(node.left), node);
            }
            else if (ts.isJsxOpeningLikeElement(node)) {
                put(elements, node.tagName.getText().split('.').at(-1), node);
            }
        });
    }

    // ---- the words an expression can stand for
    const strip = (node) => {
        while (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node) || ts.isAwaitExpression(node) || (ts.isJsxExpression(node) && node.expression))) {
            node = node.expression;
        }
        return node;
    };
    const symbolOf = (node) => {
        let symbol = checker.getSymbolAtLocation(node);
        if (symbol && symbol.flags & ts.SymbolFlags.Alias) {
            symbol = checker.getAliasedSymbol(symbol);
        }
        return symbol;
    };
    const wordsOfType = (node) => {
        const type = checker.getTypeAtLocation(node), kinds = type.isUnion() ? type.types : [type];
        const words = kinds.filter((kind) => !(kind.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)));
        return words.length && words.every((kind) => kind.isStringLiteral() || kind.isNumberLiteral()) ? words.map(({ value }) => String(value)) : undefined;
    };
    class Result {
        words = new Set();
        holes = [];
        add(word) {
            this.words.add(word);
        }
        hole(node, why) {
            this.holes.push({ place: placeOf(node), text: node.getText().slice(0, 80), why });
        }
        merge(other) {
            other.words.forEach((word) => this.words.add(word));
            this.holes.push(...other.holes);
        }
    }
    const isNumber = (node) => {
        const type = checker.getTypeAtLocation(node);
        return !!(type.flags & ts.TypeFlags.NumberLike) && !type.isNumberLiteral() && !(type.flags & ts.TypeFlags.EnumLike);
    };
    const active = new Set();
    /** Parameters that stand for what one certain caller hands over, while his words are looked for. */
    const bound = new Map();
    let budget = 0;
    /** `steps` lead from the expression to the wanted part: a property, a place in a list, any element, the value in a map. */
    function follow(given, steps, out, depth = 0) {
        const node = strip(given);
        if (!node) {
            return;
        }
        const id = `${node.getSourceFile().fileName}:${node.pos}:${node.end}:${JSON.stringify(steps)}`;
        if (active.has(id)) {
            return;
        }
        if (depth > MAX_DEPTH || --budget < 0) {
            out.hole(node, depth > MAX_DEPTH ? 'too deep' : 'too many ways');
            return;
        }
        active.add(id);
        try {
            followNode(node, steps, out, depth + 1);
        }
        finally {
            active.delete(id);
        }
    }
    const evaluate = (node, steps = [], depth = 0) => {
        const out = new Result();
        follow(node, steps, out, depth);
        return out;
    };
    function join(parts, out, depth, node) {
        let heads = [''];
        for (const part of parts) {
            let words = [part];
            if (typeof part !== 'string' && isNumber(part)) {
                out.hole(part, 'a number');
                return;
            }
            if (typeof part !== 'string') {
                const result = evaluate(part, [], depth);
                result.holes.forEach((hole) => out.holes.push(hole));
                words = [...result.words];
                if (!words.length) {
                    if (!result.holes.length) {
                        out.hole(node, 'no words found');
                    }
                    return;
                }
            }
            if (heads.length * words.length > MAX_WORDS || Math.max(...heads.map(({ length }) => length)) + Math.max(...words.map(({ length }) => length)) > MAX_LENGTH) {
                out.hole(node, 'a text that grows without end');
                return;
            }
            heads = heads.flatMap((head) => words.map((word) => head + word));
        }
        heads.forEach((word) => out.add(word));
    }
    function followNode(node, steps, out, depth) {
        const [step, ...rest] = steps, K = ts.SyntaxKind;
        if (ts.isConditionalExpression(node)) {
            follow(node.whenTrue, steps, out, depth);
            follow(node.whenFalse, steps, out, depth);
            return;
        }
        if (ts.isBinaryExpression(node)) {
            const kind = node.operatorToken.kind;
            if (kind === K.BarBarToken || kind === K.QuestionQuestionToken) {
                follow(node.left, steps, out, depth);
                follow(node.right, steps, out, depth);
                return;
            }
            if ([K.AmpersandAmpersandToken, K.CommaToken, K.EqualsToken, K.QuestionQuestionEqualsToken].includes(kind)) {
                follow(node.right, steps, out, depth);
                return;
            }
            if (kind === K.PlusToken && !step) {
                join([node.left, node.right], out, depth, node);
                return;
            }
        }
        if (node.kind === K.NullKeyword || node.kind === K.FalseKeyword || (ts.isIdentifier(node) && node.text === 'undefined')) {
            return;
        }
        if (!step) {
            if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) {
                out.add(node.text);
                return;
            }
            if (ts.isTemplateExpression(node)) {
                join([node.head.text, ...node.templateSpans.flatMap((span) => [span.expression, span.literal.text])], out, depth, node);
                return;
            }
            const words = wordsOfType(node);
            if (words) {
                words.forEach((word) => out.add(word));
                return;
            }
        }
        if (ts.isArrayLiteralExpression(node) && step) {
            const wanted = step.index !== undefined && !node.elements.some(ts.isSpreadElement) ? node.elements.slice(step.index, step.index + 1) : node.elements;
            wanted.forEach((element) => ts.isSpreadElement(element) ? follow(element.expression, steps, out, depth) : follow(element, rest, out, depth));
            return;
        }
        if (ts.isObjectLiteralExpression(node) && step) {
            for (const property of node.properties) {
                if (ts.isSpreadAssignment(property)) {
                    follow(property.expression, steps, out, depth);
                }
                else if ((step.any || step.value || nameOf(property.name) === step.name || ts.isComputedPropertyName(property.name)) && (ts.isPropertyAssignment(property))) {
                    follow(property.initializer, rest, out, depth);
                }
                else if (ts.isShorthandPropertyAssignment(property) && property.name.text === step.name) {
                    followSymbol(checker.getShorthandAssignmentValueSymbol(property), rest, out, depth, node);
                }
            }
            return;
        }
        if (ts.isNewExpression(node) && step) {
            const name = lastName(node.expression), [first] = node.arguments ?? [];
            if (['Map', 'WeakMap'].includes(name)) {
                if (first) {
                    follow(first, step.value ? [ANY, { index: 1 }, ...rest] : [ANY, ...rest], out, depth);
                }
                return;
            }
            if (name === 'Set') {
                if (first) {
                    follow(first, [ANY, ...rest], out, depth);
                }
                return;
            }
        }
        if (ts.isArrowFunction(node) && !step && ts.isCallExpression(node.body) && lastName(node.body.expression) === 'get') {
            follow(node.body.arguments[0], [], out, depth);
            return;
        }
        if (ts.isIdentifier(node)) {
            followSymbol(symbolOf(node), steps, out, depth, node);
            return;
        }
        if (ts.isPropertyAccessExpression(node)) {
            const symbol = symbolOf(node.name);
            if (symbol && symbol.declarations?.some((declaration) => ts.isEnumMember(declaration) || ts.isVariableDeclaration(declaration))) {
                followSymbol(symbol, steps, out, depth, node);
                return;
            }
            const direct = evaluate(node.expression, [{ name: node.name.text }, ...steps], depth);
            if (direct.words.size && !direct.holes.length) {
                out.merge(direct);
                return;
            }
            followProperty(node, symbol, steps, out, depth);
            return;
        }
        if (ts.isElementAccessExpression(node)) {
            const at = strip(node.argumentExpression);
            follow(node.expression, [ts.isNumericLiteral(at) ? { index: Number(at.text) } : ts.isStringLiteralLike(at) ? { name: at.text } : ANY, ...steps], out, depth);
            return;
        }
        if (ts.isCallExpression(node)) {
            followCall(node, steps, out, depth);
            return;
        }
        out.hole(node, `not followed: ${K[node.kind]}`);
    }
    /** `const [value, setValue] = useState(first)`: the first value and everything that is set later. */
    function followState(node, steps, out, depth) {
        const [first] = node.arguments, pattern = node.parent.name;
        const give = (value) => value && (ts.isArrowFunction(strip(value)) ? returnsOf(strip(value)) : [value]).forEach((expression) => follow(expression, steps, out, depth));
        give(first);
        const setter = pattern && ts.isArrayBindingPattern(pattern) ? pattern.elements[1]?.name : undefined;
        for (const call of setter ? calls.get(nameOf(setter)) ?? [] : []) {
            if (symbolOf(call.expression) === symbolOf(setter)) {
                give(call.arguments[0]);
            }
        }
    }
    function followCall(node, steps, out, depth) {
        const [step, ...rest] = steps, callee = node.expression;
        if (lastName(callee) === 'useState' && step?.index === 0) {
            followState(node, rest, out, depth);
            return;
        }
        if (lastName(callee) === 'useMemo') {
            returnsOf(strip(node.arguments[0])).forEach((expression) => follow(expression, steps, out, depth));
            return;
        }
        if (ts.isPropertyAccessExpression(callee)) {
            const name = callee.name.text, target = callee.expression, owner = lastName(target);
            if (name === 'get') {
                follow(target, [VALUE, ...steps], out, depth);
                return;
            }
            if (name === 'set' && step?.value) {
                follow(node.arguments[1], rest, out, depth);
                follow(target, steps, out, depth);
                return;
            }
            if (owner === 'Object' && ['values', 'entries', 'keys', 'freeze', 'fromEntries'].includes(name)) {
                if (name === 'freeze') {
                    follow(node.arguments[0], steps, out, depth);
                }
                else if (name === 'values') {
                    follow(node.arguments[0], [ANY, ...rest], out, depth);
                }
                else if (name === 'entries' && rest[0]?.index === 1) {
                    follow(node.arguments[0], [ANY, ...rest.slice(1)], out, depth);
                }
                else {
                    out.hole(node, `Object.${name}`);
                }
                return;
            }
            if (owner === 'Array' && name === 'from') {
                follow(node.arguments[0], steps, out, depth);
                return;
            }
            if (['map', 'flatMap'].includes(name) && step) {
                returnsOf(strip(node.arguments[0])).forEach((expression) => follow(expression, name === 'map' ? rest : steps, out, depth));
                return;
            }
            if (SAME_LIST.has(name) && step) {
                follow(target, steps, out, depth);
                return;
            }
            if (ONE_OF_LIST.has(name)) {
                follow(target, [ANY, ...steps], out, depth);
                return;
            }
            if (['toLowerCase', 'toUpperCase', 'trim'].includes(name)) {
                const result = evaluate(target, steps, depth);
                result.words.forEach((word) => out.add(name === 'toLowerCase' ? word.toLowerCase() : name === 'toUpperCase' ? word.toUpperCase() : word.trim()));
                out.holes.push(...result.holes);
                return;
            }
        }
        const declaration = checker.getResolvedSignature(node)?.declaration;
        const returns = declaration ? returnsOf(declaration) : [];
        if (returns.length) {
            returns.forEach((expression) => follow(expression, steps, out, depth));
            return;
        }
        out.hole(node, 'call into the unknown');
    }
    function returnsOf(fn) {
        if (fn && ts.isIdentifier(fn)) {
            const declaration = symbolOf(fn)?.declarations?.[0];
            fn = declaration && ts.isVariableDeclaration(declaration) ? strip(declaration.initializer) : declaration;
        }
        if (!fn?.body) {
            return [];
        }
        if (!ts.isBlock(fn.body)) {
            return [fn.body];
        }
        const found = [];
        const visit = (node) => {
            if (ts.isReturnStatement(node) && node.expression) {
                found.push(node.expression);
            }
            else if (!ts.isFunctionLike(node)) {
                ts.forEachChild(node, visit);
            }
        };
        ts.forEachChild(fn.body, visit);
        return found;
    }
    function followSymbol(symbol, steps, out, depth, node) {
        const declaration = symbol?.valueDeclaration ?? symbol?.declarations?.[0];
        if (!declaration) {
            out.hole(node, 'unknown name');
            return;
        }
        followDeclaration(declaration, symbol, steps, out, depth, node);
    }
    function followDeclaration(declaration, symbol, steps, out, depth, node) {
        if (ts.isVariableDeclaration(declaration)) {
            const list = declaration.parent;
            if (ts.isForOfStatement(list.parent) && list.parent.initializer === list) {
                follow(list.parent.expression, [ANY, ...steps], out, depth);
                return;
            }
            if (declaration.initializer) {
                follow(declaration.initializer, steps, out, depth);
            }
            for (const { left, right } of assignments.get(nameOf(declaration.name)) ?? []) {
                if (ts.isIdentifier(left) && symbolOf(left) === symbol) {
                    follow(right, steps, out, depth);
                }
            }
            addedTo(symbol, nameOf(declaration.name), steps, out, depth);
            return;
        }
        if (ts.isBindingElement(declaration)) {
            const pattern = declaration.parent, owner = pattern.parent;
            const step = ts.isArrayBindingPattern(pattern) ? { index: pattern.elements.indexOf(declaration) } : { name: nameOf(declaration.propertyName ?? declaration.name) };
            if (declaration.initializer) {
                follow(declaration.initializer, steps, out, depth);
            }
            followDeclaration(owner, undefined, [step, ...steps], out, depth, node);
            return;
        }
        if (ts.isParameter(declaration)) {
            followParameter(declaration, steps, out, depth, node);
            return;
        }
        if (ts.isPropertyAssignment(declaration)) {
            follow(declaration.initializer, steps, out, depth);
            return;
        }
        if (ts.isEnumMember(declaration)) {
            const value = checker.getConstantValue(declaration);
            value === undefined ? out.hole(node, 'enum') : out.add(String(value));
            return;
        }
        if (ts.isPropertyDeclaration(declaration) || ts.isPropertySignature(declaration)) {
            followProperty(node, symbol, steps, out, depth);
            return;
        }
        if (ts.isFunctionLike(declaration)) {
            returnsOf(declaration).forEach((expression) => follow(expression, steps, out, depth));
            return;
        }
        out.hole(node, `declared as ${ts.SyntaxKind[declaration.kind]}`);
    }
    /** `list.push(x)` and `map.set(k, v)` outside of the declaration. */
    function addedTo(symbol, name, steps, out, depth) {
        const [step, ...rest] = steps;
        for (const call of step ? sets.get(name) ?? [] : []) {
            const target = strip(call.expression.expression), kind = call.expression.name.text;
            if (symbolOf(ts.isPropertyAccessExpression(target) ? target.name : target) !== symbol) {
                continue;
            }
            if (kind === 'set' && step.value) {
                follow(call.arguments[1], rest, out, depth);
            }
            else if (kind !== 'set') {
                call.arguments.forEach((argument) => ts.isSpreadElement(argument) ? follow(argument.expression, steps, out, depth) : follow(argument, rest, out, depth));
            }
        }
    }
    const sharesDeclaration = (one, other) => one && other && (one === other || one.declarations?.some((declaration) => other.declarations?.includes(declaration)));
    const wanted = new Map();
    const wantedProperty = (holder, name) => {
        const known = wanted.get(holder) ?? wanted.set(holder, new Map()).get(holder);
        if (!known.has(name)) {
            const type = checker.getContextualType(holder);
            known.set(name, (type?.isUnion() ? type.types : type ? [type] : []).map((kind) => checker.getPropertyOfType(kind, name)).filter(Boolean));
        }
        return known.get(name);
    };
    /** Everything written into a property of this meaning, wherever it happens. */
    function followProperty(node, symbol, steps, out, depth) {
        const name = symbol?.name ?? (ts.isPropertyAccessExpression(node) ? node.name.text : node.getText());
        if (!symbol) {
            out.hole(node, 'property without a type');
            return;
        }
        let count = 0;
        for (const entry of values.get(name) ?? []) {
            const holder = entry.parent;
            const isSame = ts.isPropertyDeclaration(entry) ? symbol.declarations?.includes(entry)
                : symbol.declarations?.includes(entry) || wantedProperty(holder, name).some((property) => sharesDeclaration(property, symbol));
            if (!isSame) {
                continue;
            }
            const value = ts.isShorthandPropertyAssignment(entry) ? undefined : entry.initializer;
            if (ts.isShorthandPropertyAssignment(entry)) {
                count++;
                followSymbol(checker.getShorthandAssignmentValueSymbol(entry), steps, out, depth, entry.name);
            }
            else if (value) {
                count++;
                follow(value, steps, out, depth);
            }
        }
        for (const { left, right } of assignments.get(name) ?? []) {
            if (ts.isPropertyAccessExpression(left) && sharesDeclaration(symbolOf(left.name), symbol)) {
                count++;
                follow(right, steps, out, depth);
            }
        }
        addedTo(symbol, name, steps, out, depth);
        const declaration = symbol.declarations?.[0];
        if (declaration && ts.isParameter(declaration)) {
            count++;
            followParameter(declaration, steps, out, depth, node);
        }
        if (declaration && (ts.isGetAccessor(declaration) || ts.isMethodDeclaration(declaration))) {
            returnsOf(declaration).forEach((expression) => (count++, follow(expression, steps, out, depth)));
        }
        if (!count) {
            out.hole(node, 'nothing gives this property a value');
        }
    }
    /** The name a function is called by: its own, that of its class, or `const f = (x) => ...`, `memo((props) => ...)`, `f = (x) => ...`. */
    function calledAs(fn) {
        const own = ts.isConstructorDeclaration(fn) ? nameOf(fn.parent.name) : nameOf(fn.name);
        if (own) {
            return own;
        }
        let holder = fn.parent;
        while (holder && (ts.isParenthesizedExpression(holder) || ts.isAsExpression(holder) || ts.isCallExpression(holder))) {
            holder = holder.parent;
        }
        return holder && (ts.isVariableDeclaration(holder) || ts.isPropertyDeclaration(holder) || ts.isPropertyAssignment(holder)) ? nameOf(holder.name) : undefined;
    }
    function followParameter(parameter, steps, out, depth, node) {
        if (bound.has(parameter)) {
            follow(bound.get(parameter), steps, out, depth);
            return;
        }
        const fn = parameter.parent, index = fn.parameters.filter((entry) => nameOf(entry.name) !== 'this').indexOf(parameter);
        if (parameter.initializer) {
            follow(parameter.initializer, steps, out, depth);
        }
        let outer = fn.parent;
        while (outer && (ts.isParenthesizedExpression(outer) || ts.isAsExpression(outer))) {
            outer = outer.parent;
        }
        if ((ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) && ts.isCallExpression(outer) && ts.isPropertyAccessExpression(outer.expression)) {
            const list = outer.expression.name.text, target = outer.expression.expression;
            if (LIST_CALLS.has(list) && (index === 0 || list === 'sort')) {
                follow(target, [ANY, ...steps], out, depth);
                return;
            }
            if (list === 'from' && outer.arguments[1] === fn) {
                index === 0 ? follow(outer.arguments[0], [ANY, ...steps], out, depth) : out.hole(node, 'number of an element');
                return;
            }
        }
        const name = calledAs(fn), isConstructor = ts.isConstructorDeclaration(fn);
        if (!name) {
            out.hole(node, 'parameter of a function without a name');
            return;
        }
        let count = 0;
        const [step, ...rest] = steps;
        if (index === 0 && step?.name) {
            for (const element of elements.get(name) ?? []) {
                for (const attribute of element.attributes.properties) {
                    if (ts.isJsxSpreadAttribute(attribute)) {
                        count++;
                        follow(attribute.expression, steps, out, depth);
                    }
                    else if (attribute.name.getText() === step.name && attribute.initializer) {
                        count++;
                        follow(attribute.initializer, rest, out, depth);
                    }
                }
            }
            // createElement(Part, { ... }), jsx(Part, { ... })
            for (const call of ['createElement', 'jsx', 'jsxs'].flatMap((maker) => calls.get(maker) ?? [])) {
                const [part, props] = call.arguments;
                if (part && lastName(part) === name && props) {
                    count++;
                    follow(props, steps, out, depth);
                }
            }
            // { component: Part, props: { ... } }
            for (const entry of values.get('component') ?? []) {
                if (ts.isPropertyAssignment(entry) && lastName(strip(entry.initializer)) === name && ts.isObjectLiteralExpression(entry.parent)) {
                    count++;
                    follow(entry.parent, [{ name: 'props' }, ...steps], out, depth);
                }
            }
        }
        // Nobody outside of its file can call a private method, whatever else has the same name.
        const isPrivate = fn.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.PrivateKeyword) || (fn.name && ts.isPrivateIdentifier(fn.name));
        const callers = [...calls.get(name) ?? [], ...isConstructor ? calls.get('super') ?? [] : []].filter((call) => !isPrivate || call.getSourceFile() === fn.getSourceFile());
        if (callers.length > MAX_CALLERS) {
            out.hole(node, `${callers.length} calls of ${name}`);
            return;
        }
        for (const call of callers) {
            const declaration = checker.getResolvedSignature(call)?.declaration;
            const isOurs = declaration ? declaration === fn || declaration.parent === fn.parent && nameOf(declaration.name) === nameOf(fn.name) : lastName(call.expression) !== 'super';
            const argument = call.arguments?.[index];
            if (!isOurs) {
                // An interface in between: the same name with the same number of places counts as well.
                if (!declaration || !(ts.isMethodSignature(declaration) || ts.isPropertySignature(declaration) || ts.isFunctionTypeNode(declaration)) || nameOf(declaration.name ?? declaration.parent?.name) !== name) {
                    continue;
                }
                if (argument && !checker.isTypeAssignableTo(checker.getTypeAtLocation(argument), checker.getTypeAtLocation(parameter))) {
                    continue;
                }
            }
            count++;
            if (argument) {
                ts.isSpreadElement(argument) ? follow(argument.expression, [ANY, ...steps], out, depth) : follow(argument, steps, out, depth);
            }
        }
        if (!count) {
            out.hole(node, `nobody calls ${name}`);
        }
    }

    // ---- the values that go into the placeholders of a text
    const textOf = (node) => node.getText().replace(/\s+/g, ' ');
    /** `(key, ...values) => strings.get(key, ...values)`: every caller asks for his own words, with his own values. */
    function askOfCallers(request, rest, callers) {
        const fn = rest.parent, own = fn.parameters.filter(({ name }) => nameOf(name) !== 'this');
        for (const call of calls.get(calledAs(fn)) ?? []) {
            if (checker.getResolvedSignature(call)?.declaration !== fn) {
                continue;
            }
            own.forEach((parameter, index) => parameter !== rest && call.arguments[index] && bound.set(parameter, call.arguments[index]));
            budget = MAX_STEPS;
            const words = [...evaluate(request.arguments[0]).words], args = call.arguments.slice(own.indexOf(rest)).map(textOf);
            own.forEach((parameter) => bound.delete(parameter));
            callers.push({ words, args, node: call, place: placeOf(call) });
        }
    }
    /** `{ args, callers }`: what the code puts into the text, in this order; `callers` if only they know the word and the values. */
    function valuesOf(request) {
        const args = [], callers = [];
        for (const argument of request.arguments.slice(1)) {
            if (!ts.isSpreadElement(argument)) {
                args.push(textOf(argument));
                continue;
            }
            const given = strip(argument.expression), declaration = ts.isIdentifier(given) ? symbolOf(given)?.valueDeclaration : undefined;
            if (declaration && ts.isParameter(declaration) && declaration.dotDotDotToken) {
                askOfCallers(request, declaration, callers);
            }
            else {
                // `...(name === undefined ? [] : [name])`
                eachNode(given, (node) => ts.isArrayLiteralExpression(node) && node.elements.forEach((element) => args.push(`${textOf(element)} (not always)`)));
            }
        }
        // `const text = strings.get('X'); ... text.replace(/%s/g, value)`
        const holder = request.parent;
        for (const call of ts.isVariableDeclaration(holder) && !args.length ? calls.get('replace') ?? [] : []) {
            const target = strip(call.expression.expression);
            if (/^\/%/.test(call.arguments[0]?.getText() ?? '') && target && ts.isIdentifier(target) && symbolOf(target) === symbolOf(holder.name)) {
                args.push(textOf(call.arguments[1]));
            }
        }
        return { args, callers };
    }

    // ---- requests and words that look like keys
    const isStrings = (node) => {
        const target = strip(node);
        if (/strings?$/i.test(lastName(target)) || (ts.isIdentifier(target) && target.text === 'strings')) {
            return true;
        }
        const type = checker.getTypeAtLocation(target);
        return ['Strings', 'StringsLike', 'StringTable'].includes(type.symbol?.name ?? type.aliasSymbol?.name);
    };
    const requests = [], literals = [];
    for (const file of files) {
        const isTool = relative(file).startsWith('src/tools/');
        eachNode(file, (node) => {
            // The table can have any name, `t.get('TS:To')`, as long as the key stands there.
            const isGet = ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ['get', 'has'].includes(node.expression.name.text) && node.arguments.length;
            if (isGet && (isStrings(node.expression.expression) || (ts.isStringLiteralLike(node.arguments[0]) && looksLikeKey(node.arguments[0].text)))) {
                budget = MAX_STEPS;
                const start = Date.now(), result = evaluate(node.arguments[0]);
                requests.push({ ms: Date.now() - start, node, place: placeOf(node.arguments[0]), text: node.arguments[0].getText(), isTool, isReached: reached.has(file), words: [...result.words], holes: result.holes, ...valuesOf(node), isTest: node.expression.name.text === 'has' });
            }
            else if (ts.isStringLiteralLike(node) && !ts.isImportDeclaration(node.parent) && !ts.isLiteralTypeNode(node.parent)) {
                literals.push({ node, place: placeOf(node), text: node.text, isTool, isReached: reached.has(file) });
            }
        });
    }
    return { ts, program, checker, files, reached, relative, placeOf, requests, literals, evaluate, eachNode, lastName, strip };
}
