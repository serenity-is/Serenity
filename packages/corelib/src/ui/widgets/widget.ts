import { addDisposingListener, bindThis, removeDisposingListener } from "@serenity-is/domwise";
import { ClassTypeInfo, Config, EditorTypeInfo, ErrorHandling, Fluent, StringLiteral, addClass, addValidationRule, appendToNode, classTypeInfo, editorTypeInfo, getCustomAttribute, getInstanceType, getTypeFullName, getTypeShortName, htmlEncode, isArrayLike, nsSerenity, registerType, toggleClass, type AttributeSpecifier, type CustomAttribute, type InterfaceType } from "../../base";
import { DeferInitAttribute } from "../../types/attributes";
import { ensureParentOrFragment, handleElementProp, isFragmentWorkaround, setElementProps } from "./widgetinternal";
import { IdPrefixType, associateWidget, deassociateWidget, getWidgetName, useIdPrefix, type WidgetProps } from "./widgetutils";
export { getWidgetFrom, tryGetWidget, useIdPrefix, type IdPrefixType, type WidgetProps } from "./widgetutils";

const afterRenderSymbol = Symbol();
const deferredInitSymbol = Symbol();
const initPromiseSymbol = Symbol();
const initializedSymbol = Symbol();

interface DeferInitInfo {
    /**
     * The `true` or `false` that the type or a base class sets, which its subclasses inherit; a class that overrides
     * deferredInit without setting it counts as `true`.
     */
    sticky?: boolean;
    /** Whether the type itself sets `"optional"`. */
    optional: boolean;
}

const deferInitInfoCache = new WeakMap<Function, DeferInitInfo>();

const hasOwn = (o: any, key: string) => o != null && Object.prototype.hasOwnProperty.call(o, key);

/** The value of the DeferInitAttribute of a class itself, not of its base classes. */
const ownDeferInit = (type: Function) => getCustomAttribute(type, DeferInitAttribute, false)?.value;

/**
 * Reads the DeferInitAttribute values of a widget type and its base classes, and whether they override deferredInit,
 * which don't change once they are defined.
 */
function getDeferInitInfo(type: Function): DeferInitInfo {
    let info = deferInitInfoCache.get(type);
    if (info)
        return info;

    let sticky: boolean;
    let stickyWhy: string;
    for (let t = type; t && t !== Widget && t !== Function.prototype; t = Object.getPrototypeOf(t)) {
        // a method named like the attribute would silently never run
        if (typeof (hasOwn(t.prototype, "deferInit") && t.prototype.deferInit) === "function")
            throw new Error(`${getTypeFullName(t)} has a deferInit() method; did you mean deferredInit()?`);

        const own = ownDeferInit(t);
        if (own != null && own !== true && own !== false && own !== "optional")
            throw new Error(`${getTypeFullName(t)} has deferInit ${JSON.stringify(own)}; it can be true, false or "optional".`);

        // a class that overrides deferredInit, which runs only when it defers, defers unless it supports both
        const overrides = hasOwn(t.prototype, "deferredInit");
        if (own === false && overrides)
            throw new Error(`${getTypeFullName(t)} has deferInit false, but overrides deferredInit(), which would never run.`);

        const value = own === true || own === false ? own : own == null && overrides ? true : undefined;
        if (value === undefined)
            continue;

        const why = `${getTypeFullName(t)} ${own == null ? "overrides deferredInit()" : "has deferInit " + own}`;
        if (sticky === undefined) {
            sticky = value;
            stickyWhy = why;
        }
        else if (sticky !== value)
            throw new Error(`${stickyWhy}, but its base class ${why}; a subclass can't change whether it defers its initialization.`);
    }

    info = { sticky, optional: ownDeferInit(type) === "optional" };
    deferInitInfoCache.set(type, info);
    return info;
}

/**
 * Warns in development when an element is not found as the widget defers its initialization and it hasn't started, so
 * its contents are not rendered yet, e.g. in a constructor, where binding an event to the empty result does nothing.
 */
function warnIfNotInitStarted(widget: any, id: string) {
    if (widget.domNode && widget[deferredInitSymbol] && !widget[initPromiseSymbol] && ErrorHandling.isDevelopmentMode())
        console.warn(`${getTypeFullName(getInstanceType(widget))} has no '${id}' element yet, as its initialization has not started. ` +
            `Find it in deferredInit(), after "await super.deferredInit()", or after "await widget.initAsync()".`);
}

/**
 * The base class for all Serenity widgets. A widget wraps a DOM node, manages
 * its lifecycle (create/destroy), associates itself with its element for later
 * lookup, and provides helpers for id prefixes, validation and rendering.
 * @typeParam P - The widget's options/props type.
 */
export class Widget<P = {}> {
    private static nextWidgetNumber = 0;
    /** The widget's options/props. */
    declare protected readonly options: WidgetProps<P>;
    /** A unique name for this widget instance, used for event namespacing. */
    declare public readonly uniqueName: string;
    /** The id prefix used for this widget's child element ids. */
    declare public readonly idPrefix: string;
    /** The DOM node this widget is bound to. */
    declare public readonly domNode: HTMLElement;

    /**
     * Whether the classes that neither have a DeferInitAttribute (see Attributes.deferInit) nor override
     * {@link deferredInit}, nor have a base class that says `true` or `false`, defer their initialization; false by
     * default. An application whose widgets are written for deferred
     * initialization turns it on in its script init, before any widget is created.
     */
    static defaultDeferInit = false;

    /**
     * Gets whether a widget of a type defers its initialization to {@link deferredInit}, which {@link init} or
     * {@link initAsync} runs once all the constructors are done, and which may wait. It is as the DeferInitAttribute
     * (see Attributes.deferInit) of the type or a base class says, `true` for a class that overrides
     * {@link deferredInit}, else as {@link defaultDeferInit} says. It throws when the type and its base classes say
     * conflicting things, e.g. a class has `false` but overrides {@link deferredInit}.
     * @param type - The widget type.
     * @param requested - Whether the creator of the widget asks for it, see WidgetProps.deferInit, which counts
     * only for a class whose own attribute says `"optional"`.
     */
    public static isDeferredInit(type: Function, requested?: boolean): boolean {
        if (!type)
            return false;

        const info = getDeferInitInfo(type);
        return info.sticky ?? (info.optional && requested != null ? !!requested : Widget.defaultDeferInit);
    }

    /**
     * Whether this widget defers its initialization, see {@link isDeferredInit}.
     */
    protected get usesDeferredInit(): boolean {
        return !!(this as any)[deferredInitSymbol];
    }

    /**
     * Whether the widget is initialized: always for one that initializes in its constructor, and for one that
     * defers its initialization (see {@link isDeferredInit}), once its {@link deferredInit} is done.
     */
    protected get initialized(): boolean {
        return !this.usesDeferredInit || !!(this as any)[initializedSymbol];
    }

    /**
     * Starts the initialization of a widget that defers it, if it hasn't started, and tells whether it is
     * initialized now, e.g. as it had nothing to wait for. A method that needs the widget initialized waits for
     * {@link initAsync} when it is not, e.g. `if (!this.initNow()) return void this.initAsync().then(...)`.
     */
    protected initNow(): boolean {
        if (!this.initialized)
            this.init();
        return this.initialized;
    }

    /**
     * Creates a widget bound to the given props, resolving the DOM node,
     * associating the widget with it and rendering its contents.
     * @param props - The widget props, including the target element.
     */
    constructor(props: WidgetProps<P>) {
        if (isArrayLike(props)) {
            this.domNode = ensureParentOrFragment(props[0]);
            this.options = {} as any;
        }
        else {
            this.options = props ?? {} as any;
            this.domNode = handleElementProp(getInstanceType(this), this.options);
        }

        delete this.options.element;
        setElementProps(this, this.props as any);

        this.uniqueName = getWidgetName(getInstanceType(this)) + (Widget.nextWidgetNumber++).toString();

        associateWidget(this);

        addDisposingListener(this.domNode, bindThis(this).destroy, this.uniqueName);

        this.idPrefix = (this.options as any)?.idPrefix ?? (this.uniqueName + '_');

        (this as any)[afterRenderSymbol] = [];
        this.addCssClass();

        if (Widget.isDeferredInit(getInstanceType(this), (this.options as WidgetProps<{}>).deferInit)) {
            (this as any)[deferredInitSymbol] = true;
            // the creators of the widgets call init, e.g. JSX and Widget.create; a widget made with new and used
            // without it is initialized before anything else happens
            queueMicrotask(() => this.domNode && this.init());
        }
        else
            this.internalRenderContents();
    }

    /**
     * Destroys the widget, removing its association with the DOM node, its CSS
     * classes and its event handlers.
     */
    public destroy(): void {
        if (this.domNode) {
            removeDisposingListener(this.domNode, bindThis(this).destroy);
            deassociateWidget(this);
            toggleClass(this.domNode, this.getCssClass(), false);
            Fluent.off(this.domNode, '.' + this.uniqueName);
            delete (this as any).domNode;
        }
    }

    /**
     * Creates the default DOM element for a widget.
     * @returns A new `div` element.
     */
    static createDefaultElement(): HTMLElement {
        return document.createElement("div");
    }

    /**
     * Returns a Fluent(this.domNode) object
     */
    public get element(): Fluent {
        return Fluent(this.domNode);
    }

    /**
     * Adds the widget's CSS class to its DOM node.
     */
    protected addCssClass(): void {
        addClass(this.domNode, this.getCssClass());
    }

    /**
     * Returns the CSS class(es) applied to the widget's DOM node.
     * @returns The space-separated CSS class string.
     */
    protected getCssClass(): string {
        const type = getInstanceType(this);
        const classList: string[] = [];
        const fullClass = getTypeFullName(type).replace(/\./g, '-');
        classList.push(fullClass);

        for (const k of Config.rootNamespaces) {
            if (fullClass.startsWith(k + '-')) {
                classList.push(fullClass.substring(k.length + 1));
                break;
            }
        }

        classList.push(getTypeShortName(type));
        return classList
            .filter((v, i, a) => a.indexOf(v) === i)
            .map(s => 's-' + s)
            .join(" ");
    }

    /**
     * Returns the widget name for a type, used for association and unique names.
     * @param type - The widget type.
     * @returns The widget name.
     */
    public static getWidgetName(type: Function): string {
        return getWidgetName(type);
    }

    /**
     * Adds a validation rule to the widget's DOM node.
     * @param rule - The validation rule function, or a unique name when the
     *   two-argument overload is used.
     * @param uniqueName - A unique name for the rule, or the rule function when
     *   the two-argument overload is used.
     */
    public addValidationRule(rule: (input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) => string, uniqueName?: string): void;
    public addValidationRule(uniqueName: string, rule: (input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) => string): void;
    public addValidationRule(rule: any, uniqueName: any): void {
        addValidationRule(this.domNode, typeof rule === "function" ? rule : uniqueName,
            typeof rule === "function" ? uniqueName ?? this.uniqueName : rule);
    }

    /**
     * Finds a child element by its prefix-relative id.
     * @param id - The id relative to the widget's id prefix.
     * @returns A {@link Fluent} wrapper for the matching element.
     */
    protected byId<TElement extends HTMLElement = HTMLElement>(id: string): Fluent<TElement> {
        const result = this.element.findFirst<TElement>('#' + this.idPrefix + id);
        if (!result.getNode())
            warnIfNotInitStarted(this, id);
        return result;
    }

    /**
     * Finds a child element by its prefix-relative id.
     * @param id - The id relative to the widget's id prefix.
     * @returns The matching element, or null if not found.
     */
    protected findById<TElement extends HTMLElement = HTMLElement>(id: string): TElement {
        const result = this.domNode?.querySelector<TElement>('#' + this.idPrefix + id);
        if (!result)
            warnIfNotInitStarted(this, id);
        return result;
    }

    /**
     * Returns the closest `.field` element containing the widget's DOM node.
     * @returns A {@link Fluent} wrapper for the grid field.
     */
    public getGridField(): Fluent {
        return Fluent(this.domNode.closest('.field'));
    }

    /**
     * Registers a `change` handler on the widget's DOM node.
     * @param handler - The change event handler.
     */
    public change(handler: (e: Event) => void) {
        Fluent.on(this.domNode, "change." + this.uniqueName, handler);
    };

    /**
     * Registers a `change` handler that ignores changes originating from
     * combobox setting values.
     * @param handler - The change event handler.
     */
    public changeSelect2(handler: (e: Event) => void) {
        Fluent.on(this.domNode, "change." + this.uniqueName, e => {
            if ((e.target as HTMLElement)?.dataset?.comboboxsettingvalue)
                return;
            handler(e);
        });
    }

    /**
     * Creates a widget instance from the given params, appending its element to
     * the container and invoking the init/init callbacks.
     * @param params - The widget creation params.
     * @returns The created widget instance.
     */
    public static create<TWidget extends Widget<P>, P>(params: CreateWidgetParams<TWidget, P>) {
        const props: WidgetProps<P> = params.options ?? ({} as any);
        const node = handleElementProp(params.type as any, props);
        params.container && (isArrayLike(params.container) ? params.container[0] : params.container)?.appendChild(node);
        params.element?.(Fluent(node));
        props.element = node;
        const widget = new params.type(props as any);
        widget.init();
        params.init?.(widget);
        return widget;
    }

    /**
     * Returns a custom attribute applied to the widget's type.
     * @param attrType - The attribute type to look up.
     * @param inherit - Whether to search inherited types; defaults to true.
     * @returns The matching attribute, or null.
     */
    protected getCustomAttribute<TAttr extends CustomAttribute>(attrType: { new(...args: any[]): TAttr }, inherit: boolean = true): TAttr {
        return getCustomAttribute(getInstanceType(this), attrType, inherit);
    }

    /**
     * Queues a callback to run after the widget's contents are rendered.
     * @param callback - The callback to run after rendering.
     */
    protected afterRender(callback: () => void) {
        if (!callback)
            return;

        const queue = (this as any)[afterRenderSymbol];
        if (!queue)
            callback();
        else
            queue.push(callback);
    }

    /**
     * Initializes the widget: one that defers its initialization (see {@link isDeferredInit}) starts it, and it may end
     * later, see {@link initAsync}; others are initialized by their constructors already.
     * @returns This widget instance.
     */
    public init(): this {
        if (this.usesDeferredInit)
            // the error is reported by initAsync, and the ones that wait for it get it
            this.initAsync().then(null, () => { });
        return this;
    }

    /**
     * Initializes the widget once and waits until it is initialized: one that defers its initialization (see
     * {@link isDeferredInit}) runs its {@link deferredInit}, the first time it is called; others are initialized by their
     * constructors.
     * @returns A promise of this widget, which is rejected when its initialization fails.
     */
    public initAsync(): Promise<this> {
        if (!this.usesDeferredInit)
            return Promise.resolve(this);

        let promise: Promise<this> = (this as any)[initPromiseSymbol];
        if (promise)
            return promise;

        // kept before the initialization starts, so that an init call while it runs doesn't start another
        let resolve: (value: this) => void, reject: (reason: any) => void;
        (this as any)[initPromiseSymbol] = promise = new Promise<this>((res, rej) => { resolve = res; reject = rej; });
        try {
            const done = () => {
                (this as any)[initializedSymbol] = true;
                this.domNode && this.deferredInitDone();
            };
            const result = this.domNode ? this.deferredInit() : undefined;
            if (typeof (result as any)?.then === "function") {
                (result as PromiseLike<void>).then(() => { done(); resolve(this); }).then(null, error => {
                    console.error(error);
                    reject(error);
                });
            }
            else {
                // an initialization that had nothing to wait for is done when init returns
                done();
                resolve(this);
            }
        }
        catch (error) {
            console.error(error);
            reject(error);
        }
        return promise;
    }

    /**
     * Called once the whole {@link deferredInit} of a widget that defers its initialization is done, including the
     * code of its subclasses after their `await super.deferredInit()`, for a base class that raises an event telling
     * the widget is initialized. The subclasses put their initialization in {@link deferredInit}.
     * @internal
     */
    protected deferredInitDone(): void {
    }

    /**
     * Does the initialization of a widget that defers it (see {@link isDeferredInit}), once, when {@link init} or
     * {@link initAsync} is called after all its constructors are done. The base classes initialize what their
     * constructors would, e.g. the contents, the form or the columns, and a subclass does the work its constructor
     * would do after `await super.deferredInit()`, which may wait too. The part before its first await runs at once,
     * so a widget that is made and inited has its contents.
     */
    protected deferredInit(): void | PromiseLike<void> {
        this.internalRenderContents();
    }

    /**
     * Returns the main element for this widget or the document fragment.
     * As widgets may get their elements from props unlike regular JSX widgets, 
     * this method should not be overridden. Override renderContents() instead.
     */
    public render(): any {
        const el = this.init().domNode;
        const parent = el?.parentNode;
        if (parent instanceof DocumentFragment &&
            parent.childNodes.length > 1 &&
            (parent as any)[isFragmentWorkaround])
            return parent;
        return el;
    }

    /**
     * Renders the widget's contents and runs any queued after-render callbacks.
     */
    internalRenderContents() {
        const queue = (this as any)[afterRenderSymbol];
        if (queue) {
            const contents = this.renderContents();
            if (this.domNode && contents)
                appendToNode(this.domNode, contents);
            delete (this as any)[afterRenderSymbol];
            for (const callback of queue) callback();
        }
    }

    /**
     * Renders the widget's contents. Override this to provide custom content.
     * @returns The rendered contents.
     */
    protected renderContents(): any {
        if (this.legacyTemplateRender())
            return void 0;
        return (this.options as any).children;
    }

    /**
     * Renders the widget from a legacy `getTemplate` string, if defined.
     * @returns True if a legacy template was rendered.
     */
    protected legacyTemplateRender(): boolean {
        if (typeof (this as any).getTemplate !== "function")
            return;

        let template = (this as any).getTemplate();
        if (typeof template !== "string")
            return;

        template = template.replace(new RegExp('~_', 'g'), htmlEncode(this.idPrefix));
        this.domNode.innerHTML = template;
        return true;
    }

    /**
     * Returns the widget's props/options.
     */
    public get props(): WidgetProps<P> {
        return this.options;
    }

    /**
     * Runs a method synchronously or asynchronously depending on the widget's
     * `useAsync` flag, then invokes a continuation.
     * @param syncMethod - The synchronous method to run.
     * @param asyncMethod - The asynchronous method to run.
     * @param then - The continuation invoked with the result.
     */
    protected syncOrAsyncThen<T>(syncMethod: (() => T), asyncMethod: (() => PromiseLike<T>), then: (v: T) => void) {
        if (!(this as any).useAsync?.())
            then.call(this, syncMethod.call(this));
        else
            asyncMethod.call(this).then(then.bind(this));
    }

    /**
     * Returns an id prefix helper for resolving child element ids.
     * @returns An {@link IdPrefixType} proxy for this widget's id prefix.
     */
    protected useIdPrefix(): IdPrefixType {
        return useIdPrefix(this.idPrefix);
    }

    // jsx-dom >= 8.1.5 requires isComponent as a static property
    static readonly isComponent = true;

    /**
     * Registers this type as a class with the given type name.
     * @param typeName - The type name to register.
     * @param intfAndAttr - Optional interfaces and attributes.
     * @returns The class type info.
     */
    protected static registerClass<TypeName>(typeName: StringLiteral<TypeName>, intfAndAttr?: (InterfaceType | AttributeSpecifier)[]): ClassTypeInfo<TypeName> {
        if (Object.prototype.hasOwnProperty.call(this, Symbol.typeInfo) && this[Symbol.typeInfo])
            throw new Error(`Type ${this.name} already has a typeInfo property!`);

        const typeInfo = this[Symbol.typeInfo] = classTypeInfo(typeName, intfAndAttr);
        registerType(this);
        return typeInfo;
    }

    /**
     * Registers this type as an editor with the given type name.
     * @param typeName - The type name to register.
     * @param intfAndAttr - Optional interfaces and attributes.
     * @returns The editor type info.
     */
    protected static registerEditor<TypeName>(typeName: StringLiteral<TypeName>, intfAndAttr?: (InterfaceType | AttributeSpecifier)[]): EditorTypeInfo<TypeName> {
        if (Object.prototype.hasOwnProperty.call(this, Symbol.typeInfo) && this[Symbol.typeInfo])
            throw new Error(`Type ${this.name} already has a typeInfo property!`);

        const typeInfo = this[Symbol.typeInfo] = editorTypeInfo(typeName, intfAndAttr);
        registerType(this);
        return typeInfo;
    }

    static [Symbol.typeInfo] = this.registerClass(nsSerenity);
}

/** @deprecated Use {@link Widget} */
export const TemplatedWidget = Widget;

// jsx-dom < 8.1.5 requires isReactComponent on prototype
Object.defineProperties(Widget.prototype, { isReactComponent: { value: true } });

/**
 * Parameters for {@link Widget.create}.
 * @typeParam TWidget - The widget type to create.
 * @typeParam P - The widget's options type.
 */
export interface CreateWidgetParams<TWidget extends Widget<P>, P> {
    /** The widget type to instantiate. */
    type?: { new(options?: P): TWidget, prototype: TWidget };
    /** The options to pass to the widget. */
    options?: P & WidgetProps<{}>;
    /** The container to append the widget's element to. */
    container?: HTMLElement | ArrayLike<HTMLElement>;
    /** Callback invoked with the created element. */
    element?: (e: Fluent) => void;
    /** Callback invoked after the widget is initialized. */
    init?: (w: TWidget) => void;
}
