import { addDisposingListener, bindThis, removeDisposingListener } from "@serenity-is/domwise";
import { ClassTypeInfo, Config, EditorTypeInfo, Fluent, StringLiteral, addClass, addValidationRule, appendToNode, classTypeInfo, editorTypeInfo, getCustomAttribute, getInstanceType, getTypeFullName, getTypeShortName, htmlEncode, isArrayLike, nsSerenity, registerType, toggleClass, type AttributeSpecifier, type CustomAttribute, type InterfaceType } from "../../base";
import { ensureParentOrFragment, handleElementProp, isFragmentWorkaround, setElementProps } from "./widgetinternal";
import { IdPrefixType, associateWidget, deassociateWidget, getWidgetName, useIdPrefix, type WidgetProps } from "./widgetutils";
export { getWidgetFrom, tryGetWidget, useIdPrefix, type IdPrefixType, type WidgetProps } from "./widgetutils";

const afterRenderSymbol = Symbol();
const lateInitSymbol = Symbol();
const initPromiseSymbol = Symbol();
const initializedSymbol = Symbol();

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
     * Whether the widget does its initialization, e.g. rendering its contents and the work its constructor would do,
     * in {@link lateInitialize}, which {@link init} or {@link initAsync} runs once all the constructors are done, and
     * which may wait, e.g. for its form, instead of in its constructor. The part before its first await runs in
     * {@link init}; the code that needs the widget fully initialized waits for {@link initAsync}. Only the class's own
     * value counts, unless {@link inheritLateInit} is true, so a subclass written before its base class turned it on
     * keeps working as it was. Set it with `static override lateInit = true`.
     */
    static lateInit?: boolean;

    /**
     * Whether the classes inherit {@link lateInit} from their base classes, false by default, when only a class's own
     * value counts. An application whose widgets all support late initialization can turn it on in its script init.
     */
    static inheritLateInit = false;

    /**
     * Gets whether a widget type initializes late, see {@link lateInit}.
     * @param type - The widget type.
     */
    public static isLateInit(type: Function): boolean {
        if (!type)
            return false;

        return (Object.prototype.hasOwnProperty.call(type, "lateInit") || Widget.inheritLateInit) && (type as any).lateInit === true;
    }

    /**
     * Whether this instance of a class that can initialize late (see {@link lateInit}) does, true by default. It is
     * called from the constructor, so it may only read the options; e.g. an editor initializes late only when its
     * creator asks for it, see EditorProps.lateInit.
     */
    protected acceptsLateInit(): boolean {
        return true;
    }

    /**
     * Whether this widget initializes late, see {@link lateInit}.
     */
    protected get usesLateInit(): boolean {
        return !!(this as any)[lateInitSymbol];
    }

    /**
     * Whether the widget is initialized: always for one that initializes in its constructor, and for one that
     * initializes late (see {@link lateInit}), once its {@link lateInitialize} is done.
     */
    protected get initialized(): boolean {
        return !this.usesLateInit || !!(this as any)[initializedSymbol];
    }

    /**
     * Starts the initialization of a widget that initializes late, if it hasn't started, and tells whether it is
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

        if (Widget.isLateInit(getInstanceType(this)) && this.acceptsLateInit()) {
            (this as any)[lateInitSymbol] = true;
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
        return this.element.findFirst<TElement>('#' + this.idPrefix + id);
    }

    /**
     * Finds a child element by its prefix-relative id.
     * @param id - The id relative to the widget's id prefix.
     * @returns The matching element, or null if not found.
     */
    protected findById<TElement extends HTMLElement = HTMLElement>(id: string): TElement {
        return this.domNode?.querySelector<TElement>('#' + this.idPrefix + id);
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
     * Initializes the widget: one that initializes late (see {@link lateInit}) starts its initialization, which may
     * end later, see {@link initAsync}; others are initialized by their constructors already.
     * @returns This widget instance.
     */
    public init(): this {
        if (this.usesLateInit)
            // the error is reported by initAsync, and the ones that wait for it get it
            this.initAsync().then(null, () => { });
        return this;
    }

    /**
     * Initializes the widget once and waits until it is initialized: one that initializes late (see {@link lateInit})
     * runs its {@link lateInitialize}, the first time it is called; others are initialized by their constructors.
     * @returns A promise of this widget, which is rejected when its initialization fails.
     */
    public initAsync(): Promise<this> {
        if (!this.usesLateInit)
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
                this.domNode && this.lateInitDone();
            };
            const result = this.domNode ? this.lateInitialize() : undefined;
            if (typeof (result as any)?.then === "function") {
                (result as PromiseLike<void>).then(() => { done(); resolve(this); }, error => {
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
     * Called once the {@link lateInitialize} of a widget that initializes late is done, e.g. to raise an event that
     * tells it is initialized. It is for the base classes; the subclasses override their own hooks, e.g. afterInit.
     */
    protected lateInitDone(): void {
    }

    /**
     * Does the initialization of a widget that initializes late (see {@link lateInit}), once, when {@link init} or
     * {@link initAsync} is called after all its constructors are done: the base renders its contents, and the
     * subclasses do the work that their constructors would do, which may wait, e.g. for the form. The part before its
     * first await runs at once, so a widget that is made and inited has its contents.
     */
    protected lateInitialize(): void | PromiseLike<void> {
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
