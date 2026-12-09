import { Fluent, IconClassName, iconClassName, iconWithColor, isArrayLike, nsSerenity, type TextColor, type UtilityColor } from "../../base";
import { Widget } from "./widget";
import { Attributes } from "../../types/attributes";

/**
 * The actions of the toolbar buttons the framework itself creates, see `ToolButton.action`. Use them instead of
 * their strings when finding a button definition by its action, or when hiding or disabling the buttons of an action
 * with `Toolbar.setActionHidden` and `Toolbar.setActionDisabled`. An application or a package can have such an
 * object of its own for the actions of its buttons.
 */
export const CommonActionKeys = {
    /** The new record button of a grid. */
    Add: "add",
    /** The add file button of an upload editor. */
    AddFile: "add-file",
    /** The apply changes button of a dialog, which saves and keeps the dialog open. */
    ApplyChanges: "apply-changes",
    /** The clone button of a dialog, which is hidden unless the dialog shows it. */
    Clone: "clone",
    /** The column picker button of a grid. */
    ColumnPicker: "column-picker",
    /** The delete button of a dialog, or the one that removes the file of an upload editor. */
    Delete: "delete",
    /** The edit button of a dialog in view mode. */
    Edit: "edit",
    /** The edit filter button of a grid. */
    EditFilter: "edit-filter",
    /** The localization button of a dialog. */
    Localization: "localization",
    /** The refresh button of a grid. */
    Refresh: "refresh",
    /** The save button of a dialog, which saves and closes the dialog. */
    SaveAndClose: "save-and-close",
    /** The select all button of a grid with row selection. */
    SelectAll: "select-all",
    /** The undelete button of a dialog. */
    UndoDelete: "undo-delete"
} as const;

/**
 * The action of a toolbar button: one of {@link CommonActionKeys}, which editors suggest, or any other string for
 * the actions of an application or a package.
 */
export type ActionKey = typeof CommonActionKeys[keyof typeof CommonActionKeys] | (string & {});

/**
 * The look of a toolbar button that is a Bootstrap button, see `ToolButton.kind`: one of the theme colors, e.g.
 * `primary` for the main action or `danger`, one of them with an `outline-` prefix, `outline` for a button with a
 * border that takes the color of whatever it is on, or `link`.
 */
export type ToolButtonKind = ToolButtonKindColor | `outline-${ToolButtonKindColor}` | "outline" | "link";

/** The theme colors of {@link ToolButtonKind}. */
export type ToolButtonKindColor = Exclude<UtilityColor, "muted" | "white">;

/**
 * Returns the Bootstrap button classes of the kind of a toolbar button.
 * @param kind - The kind of the button.
 * @returns The css classes, e.g. `btn btn-primary`, or null without a kind.
 */
export function toolButtonKindClass(kind: ToolButtonKind): string {
    return !kind ? null : "btn " + (kind === "outline" ? "btn-outline-secondary" : "btn-" + kind);
}

/**
 * Props describing a single toolbar button.
 */
export interface ToolButtonProps {
    /** Optional action name stored on the button's `data-action` attribute, see {@link CommonActionKeys}. */
    action?: ActionKey;
    /** The button's title (text or element). */
    title?: string | HTMLElement | SVGElement | MathMLElement | DocumentFragment;
    /** Optional tooltip hint shown on hover. */
    hint?: string;
    /** Optional CSS class(es) applied to the button. */
    cssClass?: string;
    /** Optional icon class name to display before the title. */
    icon?: IconClassName;
    /**
     * The color of the icon of a plain button, e.g. `green` for the new record button of a grid. It is not used
     * when the button has a {@link kind}, as its icon has the color of its text then, or when the icon has a color
     * class (`text-*`) of its own.
     */
    iconColor?: TextColor;
    /**
     * Makes the button a Bootstrap button of a kind, e.g. `primary` for the main action of a dialog, `danger`, or
     * `outline-secondary`, instead of the plain tool button it is by default. Its icon has the color of its text
     * then, so {@link iconColor} and a color class in the icon are left out.
     */
    kind?: ToolButtonKind;
    /** Handler invoked when the button is clicked. */
    onClick?: (e: MouseEvent & { currentTarget: EventTarget & HTMLElement }) => void;
    /** Callback invoked with the created button element. */
    ref?: (el: HTMLElement) => void;
    /** Whether the button is visible; may be a function evaluated on update. */
    visible?: boolean | (() => boolean);
    /** Whether the button is disabled; may be a function evaluated on update. */
    disabled?: boolean | (() => boolean);
}

/**
 * A toolbar button definition, extending {@link ToolButtonProps} with hotkey
 * and separator support.
 */
export interface ToolButton extends ToolButtonProps {
    /** Optional hotkey binding (e.g. "ctrl+s"). */
    hotkey?: string;
    /** Whether the browser's default hotkey behavior should be allowed. */
    hotkeyAllowDefault?: boolean;
    /** Optional context element to which the hotkey is bound. */
    hotkeyContext?: any;
    /** Whether (and where) a separator should be rendered before the button. */
    separator?: (false | true | 'left' | 'right' | 'both');
}

/**
 * Returns the classes of the icon of a toolbar button: with its `iconColor` for a plain button, and without any
 * text color for a button with a `kind`, whose icon has the color of its text.
 */
function toolButtonIconClass(tb: ToolButtonProps): string {
    const icon = iconClassName(tb.icon);
    if (!tb.kind)
        return iconWithColor(icon, tb.iconColor);

    return icon.split(/\s+/).filter(x => !/^text-\S/.test(x)).join(" ");
}

/**
 * Creates a toolbar button element from the given props.
 * @param tb - The button props.
 * @returns The created button element.
 */
export function ToolbarButton(tb: ToolButtonProps): HTMLElement {

    const btn = Fluent(
        <div class={["tool-button", toolButtonKindClass(tb.kind), tb.cssClass, tb.icon && "icon-tool-button", !tb.title && "no-text"]}
            title={!!tb.hint && tb.hint} onClick={e => {
                if (tb.onClick && !e.currentTarget?.classList.contains("disabled")) {
                    tb.onClick(e);
                }
            }}>
            <span class="button-inner">
                {tb.icon && <><i class={toolButtonIconClass(tb)} />{" "}</>}{tb.title}
            </span>
        </div>
    );

    if (tb.action != null)
        btn.data("action", tb.action);

    if (tb.visible === false)
        btn.hide();

    if (tb.disabled != null && typeof tb.disabled !== "function")
        btn.toggleClass("disabled", !!tb.disabled);

    if (typeof tb.visible === "function" || typeof tb.disabled == "function") {
        btn.on('updateInterface', () => {
            if (typeof tb.visible === "function")
                btn.toggle(tb.visible());

            if (typeof tb.disabled === "function")
                btn.toggleClass("disabled", !!tb.disabled());
        });
    }

    const node = btn.getNode();
    if (tb.ref) {
        tb.ref(node);
        delete tb.ref;
    }
    return node;
}

/**
 * Options for configuring a {@link Toolbar}.
 */
export interface ToolbarOptions {
    /** The buttons to render in the toolbar. */
    buttons?: ToolButton[];
    /** Optional default context element for hotkey bindings. */
    hotkeyContext?: any;
    /**
     * Called with each button the toolbar creates, before it is added to the toolbar, so it can be placed somewhere
     * else, e.g. the add button of a grid in the header of its page. A button the callback appends to another element
     * stays there and the toolbar still finds, updates and destroys it; one it leaves detached goes into the toolbar.
     */
    buttonElement?: (button: HTMLElement, tb: ToolButton) => void;
}

/**
 * A widget that renders a horizontal toolbar of buttons, supporting separators,
 * hotkeys and dynamic visibility/disabled state.
 * @typeParam P - Widget props type, constrained to {@link ToolbarOptions}.
 */
export class Toolbar<P extends ToolbarOptions = ToolbarOptions> extends Widget<P> {
    // it has nothing to wait for, and the ones that create it use it at once, so it initializes in its constructor,
    // whatever Widget.defaultDeferInit says
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity, [Attributes.deferInit(false)]);

    /**
     * Renders the toolbar contents, creating button groups and buttons.
     * @returns The rendered tool group element.
     */
    protected override renderContents(): any {

        let group = <div class="tool-group" />;

        this.element
            .addClass("s-Toolbar clearfix")
            .append(group);

        const buttons = this.options.buttons || [];
        let currentCount = 0;
        // the group a separator starts is added only when a button goes into it, as the buttonElement callback may
        // place the button somewhere else
        let nextGroup: HTMLElement;
        for (let i = 0; i < buttons.length; i++) {
            const button = buttons[i];
            if (button.separator && currentCount > 0 && !nextGroup)
                nextGroup = <div class="tool-group" /> as HTMLElement;
            const el = this.createButton(nextGroup ?? group, button);
            if (nextGroup && el.parentNode === nextGroup) {
                group.after(nextGroup);
                group = nextGroup;
                nextGroup = null;
                currentCount = 0;
            }
            if (el.parentNode === group)
                currentCount++;
        }

        return group;
    }

    /** The buttons the buttonElement callback placed outside the toolbar. */
    declare protected movedButtons: HTMLElement[];

    /** The definitions of the buttons the toolbar created. */
    declare private buttonDefs: WeakMap<HTMLElement, ToolButton>;
    /** The reasons the actions are hidden or disabled for, see {@link setActionHidden}. */
    declare private actionReasons: Record<string, { hidden?: string[], disabled?: string[] }>;
    /** What replaces the `visible` and `disabled` of the buttons of the actions, see {@link setActionHidden}. */
    declare private actionOverrides: Record<string, { hidden?: boolean, disabled?: boolean }>;
    /** The buttons whose state the toolbar itself set for their action. */
    declare private appliedStates: WeakMap<HTMLElement, { hidden?: boolean, disabled?: boolean }>;

    /**
     * Returns the buttons of the toolbar, including the ones placed outside it by the buttonElement callback.
     */
    protected getButtonElements(selector = 'div.tool-button'): HTMLElement[] {
        const result = Array.from(this.domNode?.querySelectorAll<HTMLElement>(selector) ?? []);
        this.movedButtons?.forEach(el => el.matches(selector) && result.push(el));
        return result;
    }

    /**
     * Destroys the toolbar, removing click handlers and hotkey bindings, and the buttons placed outside it.
     */
    override destroy() {
        this.getButtonElements().forEach(el => Fluent.off(el, 'click'));
        this.movedButtons?.forEach(el => el.remove());
        this.movedButtons = null;
        this.actionReasons = null;
        this.actionOverrides = null;
        this.buttonDefs = null;
        this.appliedStates = null;
        if (this.mouseTrap) {
            if (this.mouseTrap.__listeners) {
                this.mouseTrap.__listeners.forEach((li: { node: Element, type: string; fn: EventListenerOrEventListenerObject; }) => {
                    li.node.removeEventListener(li.type, li.fn);
                });
                this.mouseTrap.__listeners = null;
            }
            if (!!this.mouseTrap.destroy) {
                this.mouseTrap.destroy();
            }
            else {
                this.mouseTrap.reset();
            }
            this.mouseTrap = null;
        }

        super.destroy();
    }

    /** The Mousetrap instance used for hotkey bindings, if any. */
    declare protected mouseTrap: any;

    /**
     * Creates a button in the given container, handling separators and hotkeys. The buttonElement callback of the
     * options may place the button somewhere else.
     * @param container - The container (or array-like of containers) to append to.
     * @param tb - The button definition.
     * @returns The created button element.
     */
    createButton(container: ParentNode | ArrayLike<ParentNode>, tb: ToolButton): HTMLElement {

        if (isArrayLike(container)) {
            container = container[0];
        }

        const button = ToolbarButton(tb);
        (this.buttonDefs ??= new WeakMap()).set(button, tb);
        // a button whose action is hidden or disabled already starts so
        this.applyActionStates(button);
        this.options.buttonElement?.(button, tb);

        if (button.parentNode) {
            (this.movedButtons ??= []).push(button);
        }
        else {
            if (tb.separator === 'right' || tb.separator === 'both') {
                container.appendChild(<div class="separator" />);
            }

            container.append(button);
        }

        if (tb.hotkey && window['Mousetrap' as any] != null) {
            if (!this.mouseTrap) {
                const mouseTrap = (window['Mousetrap' as any] as any);
                const el = (tb.hotkeyContext || this.options.hotkeyContext || window.document.documentElement) as Element;
                const prevAddEventListener = el.addEventListener;
                const listeners: Array<{ node: Element, type: string, fn: EventListenerOrEventListenerObject }> = [];
                el.addEventListener = function (type: string, fn: EventListenerOrEventListenerObject, flag: boolean) {
                    listeners.push({ node: this, type, fn });
                    prevAddEventListener.call(this, type, fn, flag);
                }
                this.mouseTrap = mouseTrap(el);
                this.mouseTrap.__listeners = listeners;
                delete el.addEventListener;
                if (el.addEventListener !== prevAddEventListener) {
                    el.addEventListener = prevAddEventListener;
                }
            }
            this.mouseTrap.bind(tb.hotkey, function () {
                if (getComputedStyle(button).display !== "none") {
                    Fluent.trigger(button, "click");
                }
                return tb.hotkeyAllowDefault;
            });
        }
        return button;
    }

    /**
     * Finds a button by its CSS class name.
     * @param className - The button class name, optionally prefixed with `.`.
     * @returns A {@link Fluent} wrapper for the matching button element.
     */
    findButton(className: string) {
        if (className != null && className.startsWith('.')) {
            className = className.substring(1);
        }

        return Fluent(this.getButtonElements('div.tool-button.' + className)[0] ?? null);
    }

    /**
     * Triggers an `updateInterface` event on all buttons so dynamic
     * visibility/disabled functions are re-evaluated, and then hides and disables the ones whose action is hidden or
     * disabled, see {@link setActionHidden} and {@link setActionDisabled}.
     */
    updateInterface() {
        this.getButtonElements('.tool-button').forEach(el => {
            Fluent.trigger(el, 'updateInterface', { bubbles: false });
            this.applyActionStates(el);
        });
    }

    /**
     * Hides or shows the buttons with the given action, see `ToolButton.action`, instead of toggling the buttons
     * themselves, so that the ones that do it don't undo each other: the `updateInterface` of a grid or dialog, the
     * `visible` of the button, and the features that hide a button, e.g. the column picker button while it can't
     * be used.
     *
     * Without a reason, it replaces the `visible` of the buttons: true hides them, false shows them even if their
     * `visible` is false, e.g. the clone button of a dialog, and null leaves it to their `visible` again. With a
     * reason, e.g. the name of a feature, true hides them for that reason, whatever the above tells, and false or
     * null stops hiding them for it. A button is shown while its `visible`, or what replaces it, allows it, and its
     * action is not hidden for any reason.
     *
     * It applies at once, to the buttons created later and to the ones placed outside the toolbar as well.
     * @param action - The action of the buttons.
     * @param hidden - Whether to hide them.
     * @param reason - What hides them, so that it can be undone on its own while the others still apply.
     */
    setActionHidden(action: ActionKey, hidden: boolean | null, reason?: string): void {
        this.setActionState(action, "hidden", hidden, reason);
    }

    /**
     * Disables or enables the buttons with the given action, see `ToolButton.action`, instead of toggling their
     * `disabled` class. Without a reason, it replaces the `disabled` of the buttons: true disables them, false
     * enables them even if their `disabled` is true, and null leaves it to their `disabled` again. With a reason,
     * true disables them for that reason, and false or null stops disabling them for it. See {@link setActionHidden}.
     * @param action - The action of the buttons.
     * @param disabled - Whether to disable them.
     * @param reason - What disables them, so that it can be undone on its own while the others still apply.
     */
    setActionDisabled(action: ActionKey, disabled: boolean | null, reason?: string): void {
        this.setActionState(action, "disabled", disabled, reason);
    }

    /**
     * Whether the action is hidden by {@link setActionHidden}, for any reason or without one. It does not tell
     * whether a button with the action is shown, as its own `visible` may hide it too.
     * @param action - The action of the buttons.
     * @param reason - If passed, whether it is hidden for this reason.
     */
    isActionHidden(action: ActionKey, reason?: string): boolean {
        return this.hasActionState(action, "hidden", reason);
    }

    /**
     * Whether the action is disabled by {@link setActionDisabled}, for any reason or without one. It does not
     * tell whether a button with the action is enabled, as its own `disabled` may disable it too.
     * @param action - The action of the buttons.
     * @param reason - If passed, whether it is disabled for this reason.
     */
    isActionDisabled(action: ActionKey, reason?: string): boolean {
        return this.hasActionState(action, "disabled", reason);
    }

    private hasActionState(action: string, state: "hidden" | "disabled", reason?: string): boolean {
        if (reason)
            return !!this.actionReasons?.[action]?.[state]?.includes(reason);

        return !!this.actionReasons?.[action]?.[state]?.length || this.actionOverrides?.[action]?.[state] === true;
    }

    private setActionState(action: string, state: "hidden" | "disabled", value: boolean | null, reason?: string): void {
        if (!action || !this.domNode)
            return;

        if (reason) {
            const reasons = ((this.actionReasons ??= Object.create(null))[action] ??= {})[state] ??= [];
            const index = reasons.indexOf(reason);
            if (!!value === (index >= 0))
                return;

            if (value)
                reasons.push(reason);
            else
                reasons.splice(index, 1);
        }
        else {
            const overrides = (this.actionOverrides ??= Object.create(null))[action] ??= {};
            value = value == null ? null : !!value;
            if ((overrides[state] ?? null) === value)
                return;

            overrides[state] = value;
        }

        this.getButtonElements().forEach(el => el.dataset.action === action && this.applyActionStates(el));
    }

    /**
     * Hides and disables a button as {@link setActionHidden} and {@link setActionDisabled} tell for its action, and
     * puts back what its own `visible` and `disabled` tell when they don't any more. Only a button whose state the
     * toolbar itself set is put back, so one that something else hides, e.g. the code of a page, stays hidden.
     */
    private applyActionStates(button: HTMLElement): void {
        const action = button.dataset.action;
        const reasons = action ? this.actionReasons?.[action] : null;
        const overrides = action ? this.actionOverrides?.[action] : null;
        let applied = this.appliedStates?.get(button);
        if (!reasons && !overrides && !applied)
            return;

        const tb = this.buttonDefs?.get(button);
        const setApplied = (state: "hidden" | "disabled", value: boolean) => {
            if (!applied)
                (this.appliedStates ??= new WeakMap()).set(button, applied = {});
            applied[state] = value;
        };

        // true or false when the toolbar tells the state, null when it is left to the button
        const wanted = (state: "hidden" | "disabled"): boolean | null =>
            reasons?.[state]?.length || overrides?.[state] === true ? true : overrides?.[state] === false ? false : null;

        const hide = wanted("hidden");
        const isHidden = button.hidden || button.classList.contains("hidden") || button.style.display === "none";
        if (hide != null) {
            if (hide !== isHidden) {
                setApplied("hidden", true);
                Fluent.toggle(button, !hide);
            }
        }
        else if (applied?.hidden) {
            setApplied("hidden", false);
            Fluent.toggle(button, typeof tb?.visible === "function" ? !!tb.visible() : tb?.visible !== false);
        }

        const disable = wanted("disabled");
        if (disable != null) {
            if (disable !== button.classList.contains("disabled")) {
                setApplied("disabled", true);
                button.classList.toggle("disabled", disable);
            }
        }
        else if (applied?.disabled) {
            setApplied("disabled", false);
            button.classList.toggle("disabled", typeof tb?.disabled === "function" ? !!tb.disabled() : !!tb?.disabled);
        }
    }
}