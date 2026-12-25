/**
 * Just enough of a browser page for React and the frame of the menus: elements, events, focus, simple selectors, changes of the tree.
 * Nothing is laid out: every element lies below the one before it, and a canvas swallows what is painted.
 */
type Callback = ((event: any) => void) | { handleEvent(event: any): void };
class SmallTarget {
    private listeners: { type: string; callback: Callback; capture: boolean; once: boolean }[] = [];
    addEventListener(type: string, callback: Callback | null, options?: boolean | { capture?: boolean; once?: boolean }): void {
        const { capture = false, once = false } = typeof options === 'object' ? options : { capture: options };
        if (callback && !this.listeners.some((other) => other.type === type && other.callback === callback && other.capture === capture)) {
            this.listeners.push({ type, callback, capture, once });
        }
    }
    removeEventListener(type: string, callback: Callback | null, options?: boolean | { capture?: boolean }): void {
        const capture = typeof options === 'object' ? !!options.capture : !!options;
        this.listeners = this.listeners.filter((other) => !(other.type === type && other.callback === callback && other.capture === capture));
    }
    dispatchEvent(event: any): boolean {
        const path: SmallTarget[] = [this], put = (name: string, value: unknown): unknown => Object.defineProperty(event, name, { value, configurable: true });
        for (let at = (this as any).parentNode ?? (this === (globalThis as any).window ? null : (globalThis as any).window); at; at = at.parentNode ?? (at === (globalThis as any).window ? null : (globalThis as any).window)) {
            path.push(at);
        }
        let isStopped = false, isEnded = false;
        put('target', this);
        put('stopPropagation', () => (isStopped = true));
        put('stopImmediatePropagation', () => (isStopped = isEnded = true));
        const call = (target: SmallTarget, isCapture: boolean): void => {
            put('currentTarget', target);
            for (const { type, callback, capture, once } of [...target.listeners]) {
                if (type === event.type && capture === isCapture && !isEnded) {
                    once && target.removeEventListener(type, callback, capture);
                    typeof callback === 'function' ? callback.call(target, event) : callback.handleEvent(event);
                }
            }
        };
        for (const target of [...path].reverse()) {
            !isStopped && call(target, true);
        }
        for (const target of event.bubbles ? path : path.slice(0, 1)) {
            !isStopped && call(target, false);
        }
        return !event.defaultPrevented;
    }
}
export class SmallEvent {
    defaultPrevented = false;
    readonly timeStamp = performance.now();
    readonly isTrusted = true;
    readonly bubbles: boolean;
    detail?: unknown;
    constructor(readonly type: string, init: Record<string, unknown> = {}) {
        this.bubbles = true;
        Object.assign(this, init);
    }
    preventDefault(): void {
        this.defaultPrevented = true;
    }
    getModifierState(): boolean {
        return false;
    }
    composedPath(): unknown[] {
        return [];
    }
}
const watchers = new Set<SmallMutationObserver>();
class SmallMutationObserver {
    private places: { node: SmallNode; attributes: boolean }[] = [];
    private isAsked = false;
    constructor(private readonly callback: (records: unknown[]) => void) { }
    observe(node: SmallNode, { attributes = false }: { attributes?: boolean } = {}): void {
        this.places.push({ node, attributes });
        watchers.add(this);
    }
    disconnect(): void {
        this.places = [];
        watchers.delete(this);
    }
    note(node: SmallNode, isAttribute: boolean): void {
        if (!this.isAsked && this.places.some((place) => place.node.contains(node) && (!isAttribute || place.attributes))) {
            this.isAsked = true;
            queueMicrotask(() => {
                this.isAsked = false;
                this.places.length && this.callback([]);
            });
        }
    }
}
const changed = (node: SmallNode, isAttribute = false): void => watchers.forEach((watcher) => watcher.note(node, isAttribute));
export class SmallNode extends SmallTarget {
    parentNode: SmallNode | null = null;
    childNodes: SmallNode[] = [];
    nodeValue: string | null = null;
    constructor(readonly nodeType: number, readonly nodeName: string, readonly ownerDocument: SmallDocument | null) {
        super();
    }
    get parentElement(): SmallElement | null {
        return this.parentNode instanceof SmallElement ? this.parentNode : null;
    }
    get firstChild(): SmallNode | null {
        return this.childNodes[0] ?? null;
    }
    get lastChild(): SmallNode | null {
        return this.childNodes[this.childNodes.length - 1] ?? null;
    }
    get nextSibling(): SmallNode | null {
        const all = this.parentNode?.childNodes ?? [];
        return all[all.indexOf(this) + 1] ?? null;
    }
    get previousSibling(): SmallNode | null {
        const all = this.parentNode?.childNodes ?? [];
        return all[all.indexOf(this) - 1] ?? null;
    }
    get isConnected(): boolean {
        return !!this.ownerDocument?.contains(this);
    }
    get data(): string | null {
        return this.nodeValue;
    }
    set data(value: string | null) {
        this.nodeValue = value;
    }
    get textContent(): string {
        return this.nodeType === 3 ? this.nodeValue ?? '' : this.childNodes.map((node) => node.textContent).join('');
    }
    set textContent(text: string) {
        this.childNodes.slice().forEach((node) => this.removeChild(node));
        if (text) {
            this.appendChild(this.ownerDocument!.createTextNode(text));
        }
    }
    contains(node: SmallNode | null): boolean {
        for (let at = node; at; at = at.parentNode) {
            if (at === this) {
                return true;
            }
        }
        return false;
    }
    insertBefore<T extends SmallNode>(node: T, before: SmallNode | null): T {
        node.parentNode?.removeChild(node);
        const at = before ? this.childNodes.indexOf(before) : this.childNodes.length;
        if (at < 0) {
            throw new Error('insertBefore: the other node is no child of this one');
        }
        this.childNodes.splice(at, 0, node);
        node.parentNode = this;
        changed(this);
        return node;
    }
    appendChild<T extends SmallNode>(node: T): T {
        return this.insertBefore(node, null);
    }
    removeChild<T extends SmallNode>(node: T): T {
        const at = this.childNodes.indexOf(node);
        if (at < 0) {
            throw new Error('removeChild: no child of this node');
        }
        this.childNodes.splice(at, 1);
        node.parentNode = null;
        changed(this);
        return node;
    }
    append(...nodes: SmallNode[]): void {
        nodes.forEach((node) => this.appendChild(node));
    }
    prepend(...nodes: SmallNode[]): void {
        nodes.reverse().forEach((node) => this.insertBefore(node, this.firstChild));
    }
    remove(): void {
        this.parentNode?.removeChild(this);
    }
    getRootNode(): SmallNode {
        return this.parentNode?.getRootNode() ?? this;
    }
    querySelectorAll(selector: string): SmallElement[] {
        return this.childNodes.flatMap((node) => (node instanceof SmallElement ? [...(node.matches(selector) ? [node] : []), ...node.querySelectorAll(selector)] : []));
    }
    querySelector(selector: string): SmallElement | null {
        return this.querySelectorAll(selector)[0] ?? null;
    }
}
const kebab = (name: string): string => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
export class SmallElement extends SmallNode {
    readonly namespaceURI = 'http://www.w3.org/1999/xhtml';
    readonly attributes = new Map<string, string>();
    readonly style: any = new Proxy({} as Record<string, unknown>, {
        get: (style, name: string) => (name === 'setProperty' ? (key: string, value: string) => (style[key] = value) : name === 'removeProperty' ? (key: string) => delete style[key] : style[name] ?? ''),
    });
    readonly dataset: any = new Proxy({}, {
        // React asks everything it writes down for signs of its own.
        get: (_, name: string | symbol) => (typeof name === 'string' ? this.attributes.get(`data-${kebab(name)}`) : undefined),
        set: (_, name: string, value: string) => (this.setAttribute(`data-${kebab(name)}`, value), true),
        deleteProperty: (_, name: string) => (this.removeAttribute(`data-${kebab(name)}`), true),
    });
    readonly classList = {
        contains: (name: string): boolean => this.className.split(/\s+/).includes(name),
        add: (...names: string[]): void => void (this.className = [...new Set([...this.className.split(/\s+/), ...names])].join(' ').trim()),
        remove: (...names: string[]): void => void (this.className = this.className.split(/\s+/).filter((name) => !names.includes(name)).join(' ')),
        toggle: (name: string, isOn = !this.classList.contains(name)): void => (isOn ? this.classList.add(name) : this.classList.remove(name)),
    };
    scrollLeft = 0;
    scrollTop = 0;
    get tagName(): string {
        return this.nodeName;
    }
    get localName(): string {
        return this.nodeName.toLowerCase();
    }
    get id(): string {
        return this.getAttribute('id') ?? '';
    }
    set id(value: string) {
        this.setAttribute('id', value);
    }
    get className(): string {
        return this.getAttribute('class') ?? '';
    }
    set className(value: string) {
        this.setAttribute('class', value);
    }
    get inert(): boolean {
        return this.hasAttribute('inert');
    }
    set inert(value: boolean) {
        value ? this.setAttribute('inert', '') : this.removeAttribute('inert');
    }
    get hidden(): boolean {
        return this.hasAttribute('hidden');
    }
    set hidden(value: boolean) {
        value ? this.setAttribute('hidden', '') : this.removeAttribute('hidden');
    }
    get children(): SmallElement[] {
        return this.childNodes.filter((node): node is SmallElement => node instanceof SmallElement);
    }
    set innerHTML(_: string) {
        this.textContent = '';
    }
    getAttribute(name: string): string | null {
        return this.attributes.get(name) ?? null;
    }
    hasAttribute(name: string): boolean {
        return this.attributes.has(name);
    }
    setAttribute(name: string, value: unknown): void {
        this.attributes.set(name, String(value));
        if (name === 'inert') {
            // As in a browser: what has the focus loses it with the next picture, not at once.
            setTimeout(() => this.ownerDocument?.focused?.closest('[inert]') && (this.ownerDocument.focused = undefined), 16);
        }
        changed(this, true);
    }
    setAttributeNS(_: string | null, name: string, value: unknown): void {
        this.setAttribute(name, value);
    }
    removeAttribute(name: string): void {
        this.attributes.delete(name);
        changed(this, true);
    }
    matches(selector: string): boolean {
        return split(selector, ',').some((part) => fits(this, part));
    }
    closest(selector: string): SmallElement | null {
        return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null;
    }
    get offsetWidth(): number {
        return 100;
    }
    get offsetHeight(): number {
        return 40;
    }
    get clientWidth(): number {
        return 100;
    }
    get clientHeight(): number {
        return 40;
    }
    get offsetLeft(): number {
        return 0;
    }
    get offsetTop(): number {
        return 0;
    }
    get offsetParent(): SmallElement | null {
        return this.parentElement;
    }
    getBoundingClientRect(): { left: number; top: number; right: number; bottom: number; width: number; height: number } {
        const top = this.ownerDocument!.querySelectorAll('*').indexOf(this) * 50;
        return { left: 0, top, right: 100, bottom: top + 40, width: 100, height: 40 };
    }
    getClientRects(): unknown[] {
        return this.isConnected && !this.closest('[hidden]') ? [this.getBoundingClientRect()] : [];
    }
    scrollIntoView(): void { }
    animate(): void { }
    focus(): void {
        const page = this.ownerDocument!, { activeElement } = page;
        if (activeElement !== this && this.isConnected && !this.closest('[inert]') && this.matches('button, input, textarea, select, a, [tabindex]')) {
            page.focused = this;
            activeElement.dispatchEvent(new SmallEvent('focusout', { relatedTarget: this }));
            this.dispatchEvent(new SmallEvent('focusin', { relatedTarget: activeElement }));
        }
    }
    blur(): void {
        this.ownerDocument!.focused = undefined;
    }
    /** As with the pointer: what is inert or switched off does not get it. */
    click(): void {
        if (!this.closest('[inert]') && !this.hasAttribute('disabled')) {
            this.dispatchEvent(new SmallEvent('click', { button: 0 }));
        }
    }
}
class SmallInput extends SmallElement {
    value = '';
    checked = false;
    get type(): string {
        return this.getAttribute('type') ?? 'text';
    }
    set type(value: string) {
        this.setAttribute('type', value);
    }
}
class SmallTextArea extends SmallElement { }
class SmallSelect extends SmallElement { }
class SmallButton extends SmallElement { }
class SmallFrame extends SmallElement { }
const empty = (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(Math.max(4, width * height * 4)) });
class SmallCanvas extends SmallElement {
    width = 300;
    height = 150;
    getContext(kind: string): unknown {
        const own: Record<string, unknown> = {
            canvas: this, measureText: (text: string) => ({ width: text.length * 8 }), getImageData: (_x: number, _y: number, width: number, height: number) => empty(width, height), createImageData: empty,
        };
        return kind === '2d' ? new Proxy(own, { get: (pen, name: string) => pen[name] ?? (() => undefined), set: (pen, name: string, value) => ((pen[name] = value), true) }) : null;
    }
}
/** No picture ever arrives. */
class SmallPicture extends SmallElement {
    src = '';
    constructor() {
        super(1, 'IMG', (globalThis as any).document);
    }
    decode(): Promise<void> {
        return Promise.reject(new Error('There are no pictures here'));
    }
}
class SmallImageData {
    constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) { }
}
const KINDS: Record<string, typeof SmallElement> = { input: SmallInput, textarea: SmallTextArea, select: SmallSelect, button: SmallButton, canvas: SmallCanvas, iframe: SmallFrame };
export class SmallDocument extends SmallNode {
    focused?: SmallElement;
    readonly documentElement: SmallElement;
    readonly body: SmallElement;
    defaultView: unknown;
    fullscreenElement: unknown = null;
    readonly visibilityState = 'visible';
    /** React only listens to what is written where it finds this. */
    oninput: unknown = null;
    constructor() {
        super(9, '#document', null);
        this.documentElement = this.createElement('html');
        this.body = this.createElement('body');
        this.appendChild(this.documentElement);
        this.documentElement.appendChild(this.body);
    }
    get isConnected(): boolean {
        return true;
    }
    get activeElement(): SmallElement {
        return this.focused?.isConnected ? this.focused : this.body;
    }
    createElement(name: string): any {
        return new (KINDS[name] ?? SmallElement)(1, name.toUpperCase(), this);
    }
    createElementNS(_: string, name: string): any {
        return this.createElement(name);
    }
    createTextNode(text: string): SmallNode {
        const node = new SmallNode(3, '#text', this);
        node.nodeValue = text;
        return node;
    }
    createComment(text: string): SmallNode {
        const node = new SmallNode(8, '#comment', this);
        node.nodeValue = text;
        return node;
    }
    getElementById(id: string): SmallElement | null {
        return this.querySelector(`#${id}`);
    }
}
// ------------------------------------------------------------ selectors
/** Splits at a sign outside of brackets. */
function split(text: string, sign: string): string[] {
    const parts = [''];
    let depth = 0;
    for (const letter of text.trim()) {
        depth += '[('.includes(letter) ? 1 : '])'.includes(letter) ? -1 : 0;
        if (letter === sign && !depth) {
            parts.push('');
        }
        else {
            parts[parts.length - 1] += letter;
        }
    }
    return parts.map((part) => part.trim()).filter(Boolean);
}
/** Steps of a selector from the last to the first: `a > b c`. */
function fits(element: SmallElement, selector: string): boolean {
    const steps = split(selector, ' ');
    const last = steps.pop()!;
    if (!fitsStep(element, last)) {
        return false;
    }
    if (!steps.length) {
        return true;
    }
    const isChild = steps[steps.length - 1] === '>', rest = (isChild ? steps.slice(0, -1) : steps).join(' ');
    for (let at = element.parentElement; at; at = isChild ? null : at.parentElement) {
        if (fits(at, rest)) {
            return true;
        }
    }
    return false;
}
function fitsStep(element: SmallElement, step: string): boolean {
    const parts: string[] = step.match(/^\*|^[\w-]+|#[\w-]+|\.[\w-]+|\[[^\]]+\]|:[\w-]+(\((?:[^()]|\([^()]*\))*\))?/g) ?? [];
    return parts.every((part) => {
        const name = part.slice(1);
        if (part[0] === '#') {
            return element.id === name;
        }
        if (part[0] === '.') {
            return element.classList.contains(name);
        }
        if (part[0] === '[') {
            const [, key, , value] = /^\[([\w-]+)(="?([^"\]]*)"?)?\]$/.exec(part)!;
            return value === undefined ? element.hasAttribute(key) : element.getAttribute(key) === value;
        }
        if (part[0] === ':') {
            const inner = part.slice(part.indexOf('(') + 1, -1);
            return part.startsWith(':not(') ? !element.matches(inner)
                : part.startsWith(':is(') ? element.matches(inner)
                    : part === ':disabled' ? element.hasAttribute('disabled')
                        : part === ':focus' ? element.ownerDocument!.activeElement === element
                        : part === ':last-child' ? element.parentElement?.children.slice(-1)[0] === element
                            : part === ':empty' && !element.childNodes.length;
        }
        return part === '*' || element.localName === part;
    });
}
/** Puts the page where the program looks for one. @returns Takes it away again */
export function openPage(width = 1512, height = 860): { document: SmallDocument; root: SmallElement; close(): void } {
    const all = globalThis as any, page = new SmallDocument(), view = new SmallTarget() as any;
    class NoObserver {
        observe(): void { }
        unobserve(): void { }
        disconnect(): void { }
    }
    const storage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
    Object.assign(view, {
        innerWidth: width, innerHeight: height, devicePixelRatio: 1, document: page, performance, setTimeout, clearTimeout, setInterval, clearInterval,
        requestAnimationFrame: (callback: (now: number) => void) => setTimeout(() => callback(performance.now()), 5), cancelAnimationFrame: clearTimeout,
        getComputedStyle: () => ({ fontSize: '16px', getPropertyValue: () => '' }), matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
        localStorage: storage, sessionStorage: storage, location: { hash: '', search: '', href: 'http://localhost/' }, history: { state: null, replaceState: () => undefined, pushState: () => undefined }, HTMLIFrameElement: SmallFrame,
    });
    page.defaultView = view;
    const names = {
        window: view, document: page, Node: SmallNode, Element: SmallElement, HTMLElement: SmallElement, HTMLInputElement: SmallInput, HTMLTextAreaElement: SmallTextArea, HTMLSelectElement: SmallSelect,
        HTMLButtonElement: SmallButton, HTMLCanvasElement: SmallCanvas, HTMLIFrameElement: SmallFrame, Image: SmallPicture, ImageData: SmallImageData, Event: SmallEvent, CustomEvent: SmallEvent, MutationObserver: SmallMutationObserver, ResizeObserver: NoObserver,
        requestAnimationFrame: view.requestAnimationFrame, cancelAnimationFrame: clearTimeout, getComputedStyle: view.getComputedStyle, localStorage: storage,
    };
    const before = Object.fromEntries(Object.keys(names).map((name) => [name, Object.getOwnPropertyDescriptor(all, name)]));
    for (const [name, value] of Object.entries(names)) {
        Object.defineProperty(all, name, { value, configurable: true, writable: true });
    }
    const root = page.createElement('div');
    root.id = 'ra2web-root';
    page.body.appendChild(root);
    return {
        document: page, root,
        close: () => {
            watchers.clear();
            for (const [name, old] of Object.entries(before)) {
                old ? Object.defineProperty(all, name, old) : delete all[name];
            }
        },
    };
}
