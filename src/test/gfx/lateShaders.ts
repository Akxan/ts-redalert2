import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
/** Methods that run before the match is shown: whatever they make takes part in the rehearsal, as it hangs in the scene by then. */
const EARLY = new Set(['constructor', 'init', 'rehearse']);
/** A function, or the parts of a class that belong to one name. */
interface Routine {
    readonly file: string;
    /** Name of the class, empty for a function of its own. */
    readonly owner: string;
    readonly name: string;
    readonly isExported: boolean;
    /** Classes that it makes, and functions and methods of its own class that it calls. */
    readonly makes: Set<string>;
    readonly calls: Set<string>;
    readonly own: Set<string>;
}
function* listFiles(folder: string): Generator<string> {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const path = join(folder, entry.name);
        if (entry.isDirectory()) {
            yield* listFiles(path);
        }
        else if (/\.tsx?$/.test(entry.name)) {
            yield path;
        }
    }
}
function nameOf(node: ts.Expression): string {
    return ts.isPropertyAccessExpression(node) ? node.name.text : ts.isIdentifier(node) ? node.text : '';
}
/** Notes what a piece of code does. Functions inside of it that have no name of their own belong to it. */
function read(node: ts.Node, routine: Routine): void {
    if (ts.isNewExpression(node)) {
        routine.makes.add(nameOf(node.expression));
    }
    else if (ts.isCallExpression(node)) {
        const { expression } = node, isOwn = ts.isPropertyAccessExpression(expression) && expression.expression.kind === ts.SyntaxKind.ThisKeyword;
        if (isOwn) {
            routine.own.add(expression.name.text);
        }
        else if (ts.isIdentifier(expression)) {
            routine.calls.add(expression.text);
        }
    }
    else if (ts.isPropertyAccessExpression(node) && node.expression.kind === ts.SyntaxKind.ThisKeyword) {
        // A getter, or a method that somebody else will call.
        routine.own.add(node.name.text);
    }
    else if (ts.isIdentifier(node)) {
        // Handed over to `map` and the like.
        routine.calls.add(node.text);
    }
    ts.forEachChild(node, (child) => read(child, routine));
}
function readFile(path: string, file: string): Routine[] {
    const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, false, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const routines: Routine[] = [], known = new Map<string, Routine>();
    const add = (owner: string, name: string, node: ts.Node, isExported: boolean): void => {
        const key = `${owner}.${name}`;
        let routine = known.get(key);
        if (!routine) {
            known.set(key, routine = { file, owner, name, isExported, makes: new Set(), calls: new Set(), own: new Set() });
            routines.push(routine);
        }
        read(node, routine);
    };
    const isExported = (node: ts.Node): boolean => !!(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword));
    for (const statement of source.statements) {
        if (ts.isClassDeclaration(statement)) {
            const owner = statement.name?.text ?? '';
            for (const parent of statement.heritageClauses ?? []) {
                // Whoever makes one of these makes its parent as well.
                parent.token === ts.SyntaxKind.ExtendsKeyword && parent.types.forEach(({ expression }) => {
                    add(owner, 'constructor', expression, isExported(statement));
                    known.get(`${owner}.constructor`)!.makes.add(nameOf(expression));
                });
            }
            for (const member of statement.members) {
                const isField = ts.isPropertyDeclaration(member) && !(member.initializer && ts.isArrowFunction(member.initializer));
                const name = ts.isConstructorDeclaration(member) || isField ? 'constructor' : member.name && ts.isIdentifier(member.name) ? member.name.text : '';
                add(owner, name, member, isExported(statement));
            }
        }
        else if (ts.isFunctionDeclaration(statement) && statement.name) {
            add('', statement.name.text, statement, isExported(statement));
        }
        else if (ts.isVariableStatement(statement)) {
            for (const { name, initializer } of statement.declarationList.declarations) {
                if (ts.isIdentifier(name) && initializer && (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer))) {
                    add('', name.text, initializer, isExported(statement));
                }
            }
        }
    }
    return routines;
}
/**
 * Finds the methods that make a shader while the match goes on.
 * @param root Folder with the source code
 * @param folders Which of its parts to read
 * @returns For each of them the file, the class and the method
 */
export function findLateShaders(root: string, folders: readonly string[]): string[] {
    const routines = folders.flatMap((folder) => [...listFiles(join(root, folder))].flatMap((path) => readFile(path, relative(root, path))));
    const functions = new Map<string, Routine[]>(), makers = new Map<string, Routine[]>(), members = new Map<string, Routine>();
    const push = (map: Map<string, Routine[]>, name: string, routine: Routine) => map.set(name, [...map.get(name) ?? [], routine]);
    for (const routine of routines) {
        members.set(`${routine.file} ${routine.owner}.${routine.name}`, routine);
        if (!routine.owner) {
            push(functions, routine.name, routine);
        }
        else if (routine.name === 'constructor') {
            push(makers, routine.owner, routine);
        }
    }
    const find = (map: Map<string, Routine[]>, names: Iterable<string>, file: string) => [...names].flatMap((name) => (map.get(name) ?? []).filter((one) => one.file === file || one.isExported));
    const findOwn = ({ own, file, owner }: Routine) => [...own].flatMap((name) => members.get(`${file} ${owner}.${name}`) ?? []);
    /** Everything that can be reached from the given ones. */
    const spread = (from: Iterable<Routine>, next: (one: Routine) => readonly Routine[]): Set<Routine> => {
        const found = new Set(from);
        // A set also visits what is added on the way.
        found.forEach((one) => next(one).forEach((other) => found.add(other)));
        return found;
    };
    /** Who makes a shader when this one does. */
    const users = new Map<Routine, Routine[]>();
    for (const routine of routines) {
        const { makes, calls, file, owner, name } = routine;
        const uses = [...find(makers, makes, file), ...find(functions, calls, file), ...!owner || EARLY.has(name) ? findOwn(routine) : []];
        uses.forEach((one) => users.set(one, [...users.get(one) ?? [], routine]));
    }
    const shaders = spread(routines.filter(({ makes }) => [...makes].some((name) => /Material$/.test(name))), (one) => users.get(one) ?? []);
    /** What the early methods of a class call belongs to them. */
    const early = spread(routines.filter(({ owner, name }) => !owner || EARLY.has(name)), findOwn);
    const rehearsed = spread(routines.filter(({ name }) => name === 'rehearse'), findOwn);
    // A late method may also use a helper of the constructor, with other values than there. What has been rehearsed is known already.
    return routines.filter((routine) => !early.has(routine) && (shaders.has(routine) || findOwn(routine).some((one) => early.has(one) && !rehearsed.has(one) && shaders.has(one))))
        .map(({ file, owner, name }) => `${file} ${owner}.${name}`).sort();
}
