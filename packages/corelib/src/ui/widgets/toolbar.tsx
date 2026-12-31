import { ButtonTexts, commonIcons, Fluent, IconClassName, iconClassName, iconWithColor, isArrayLike, nsSerenity, type TextColor, type UtilityColor } from "../../base";
import { Segmented, setSegmentedCount } from "./segmented";
import { Widget } from "./widget";
import { Attributes } from "../../types/attributes";

const hotkeyNames: Record<string, string> = { mod: "Ctrl", pageup: "Page Up", pagedown: "Page Down", del: "Delete", ins: "Insert" };
const macHotkeyNames: Record<string, string> = { ...hotkeyNames, mod: "\u2318", command: "\u2318", meta: "\u2318", shift: "\u21e7", alt: "\u2325", option: "\u2325", ctrl: "\u2303" };
const isMac = () => /Mac|iPod|iPhone|iPad/.test(navigator.platform ?? "");

/**
 * The keys of a hotkey as the user knows them, e.g. `["Ctrl", "Shift", "S"]` for "mod+shift+s", or the symbols of the
 * keys on a Mac.
 * @param hotkey - The hotkey, e.g. "mod+s", see `ToolButton.hotkey`.
 * @returns The names of its keys.
 */
export function hotkeyNamesOf(hotkey: string): string[] {
    const names = isMac() ? macHotkeyNames : hotkeyNames;
    return (hotkey ?? "").split("+").map(x => x.trim()).filter(x => x)
        .map(x => names[x.toLowerCase()] ?? x.charAt(0).toUpperCase() + x.substring(1));
}

/**
 * The hotkey of a button as its item in a menu shows it, e.g. "Ctrl+Shift+S", the first one that works, or null when it
 * has none.
 * @param tb - The button.
 */
export function toolButtonHotkeyText(tb: Pick<ToolButton, "hotkey">): string | null {
    // the hotkeys are bound with Mousetrap, and there are none without it
    if (!tb.hotkey?.length || (window as any)["Mousetrap"] == null)
        return null;
    // the Option key of a Mac types other letters, so a hotkey with it doesn't work there
    const hotkey = [].concat(tb.hotkey).find((x: string) => !isMac() || !/\b(alt|option)\b/i.test(x));
    return hotkey ? hotkeyNamesOf(hotkey).join(isMac() ? "" : "+") : null;
}

/**
 * The actions of the toolbar buttons the framework itself creates, see `ToolButton.action`. Use them instead of
 * their strings when finding a button definition by its action, or when hiding or disabling the buttons of an action
 * with `Toolbar.setActionHidden` and `Toolbar.setActionDisabled`. An application or a package can have such an
 * object of its own for the actions of its buttons.
 */
export const CommonActionKeys = {
    /** The new record button of a grid. */
    Add: "add",
    /** The button of the actions menu of a toolbar, which has the buttons that are `inActionsMenu`. */
    ActionsMenu: "actions-menu",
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
    /** The toggle of a grid that shows the deleted records. */
    IncludeDeleted: "include-deleted",
    /** The cancel button of a dialog, which closes it without saving. */
    Cancel: "cancel",
    /** The button that discards the unsaved changes of a dialog and leaves it, see `EntityDialog.useUnsavedChangesGuard`. */
    DiscardChanges: "discard-changes",
    /** The button that goes back to a dialog with unsaved changes, see `EntityDialog.useUnsavedChangesGuard`. */
    KeepEditing: "keep-editing",
    /** The localization button of a dialog. */
    Localization: "localization",
    /** The button of a dialog that loads the next record of the list it was opened from, see `EntityDialog.navigationSource`. */
    NextRecord: "next-record",
    /** The button of a dialog that loads the previous record of the list it was opened from. */
    PreviousRecord: "previous-record",
    /** The stepper of a dialog with its previous and next record buttons. */
    RecordNavigation: "record-navigation",
    /** The refresh button of a grid. */
    Refresh: "refresh",
    /** The save and new item of the save button of a dialog, which saves and loads a new record. */
    SaveAndNew: "save-and-new",
    /** The save and next item of the save button of a dialog, which saves and loads the next record of the list it was opened from. */
    SaveAndNext: "save-and-next",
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
 * The type of a toolbar button, see `ToolButton.type`: a `button`, a `menu` that opens a dropdown of its items, a
 * `split` button, whose main part is a button and whose arrow opens a dropdown of its items, a `toggle` button that
 * stays pressed until it is clicked again, a `switch`, or a `segmented` control, which is a row of joined buttons one
 * of which is on, or a `stepper`, which is a previous and a next button joined with a text between them, e.g. "3 of 120".
 */
export type ToolButtonType = "button" | "menu" | "split" | "toggle" | "switch" | "segmented" | "stepper";

/**
 * Whether a toolbar button goes into the actions menu of its toolbar, see `ToolButton.inActionsMenu`: true for
 * always, or the width of the toolbar it goes into the menu below, as one of the Bootstrap breakpoints (`sm` 576,
 * `md` 768, `lg` 992, `xl` 1200, `xxl` 1400) or in pixels. `narrow` leaves it to the style sheet: the button has the
 * `in-menu-when-narrow` class and its item `tool-item-when-narrow`, and the theme shows the one or the other, e.g. by
 * a container query on the title bar of a dialog, which is what the toolbars of the dialogs with their buttons in the
 * title bar use.
 */
export type ToolButtonInActionsMenu = boolean | "sm" | "md" | "lg" | "xl" | "xxl" | number | "narrow";

const actionsMenuWidths = { sm: 576, md: 768, lg: 992, xl: 1200, xxl: 1400 };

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
    /**
     * The type of the button: a `button` by default, or a `menu` when it has {@link items}. A `split` button has
     * its own {@link onClick} for its main part, and an arrow that opens its items.
     */
    type?: ToolButtonType;
    /**
     * The items of a `menu` or `split` button. They are tool buttons themselves, so they have a title, icon,
     * action, `visible`, `disabled` and hotkey like the others, and `Toolbar.setActionHidden` and
     * `Toolbar.setActionDisabled` apply to them by their action. An item whose `kind` is `danger` is red and comes
     * after a divider, as an item with a `separator` does. A menu none of whose items is shown is hidden,
     * and a split button none of whose items is shown has no arrow, so it is a button.
     *
     * For a `segmented` control they are its segments: each has a {@link value}, and a title, an icon or both, and
     * can have a {@link count}, a hint, `visible` and `disabled`.
     *
     * For a `stepper` they are its two buttons, the previous and the next one: each has an action, an icon, a hint,
     * which is also its title in the actions menu, an `onClick`, and can have `disabled` and a hotkey.
     */
    items?: ToolButton[];
    /**
     * The text between the two buttons of a `stepper`, e.g. "3 of 120". A function is called for it again when the
     * toolbar updates its interface. A stepper without a text is only its two buttons.
     */
    text?: string | (() => string);
    /**
     * The value of the segment that is on for a `segmented` control, and the value of the segment for one of its
     * items. With a value, the control keeps what is chosen itself, starting with the value. With a function, it is
     * the state of the application: the function is called for it when the control is created, a segment is chosen,
     * and when the toolbar updates its interface, and {@link onChange} is what changes it.
     */
    value?: string | (() => string);
    /**
     * A number, or a short text, in a badge after the title of a segment of a `segmented` control, e.g. how many
     * records it filters to. A function is called for it again when the toolbar updates its interface.
     */
    count?: number | string | (() => number | string);
    /** The color of the badge of the {@link count}, e.g. `danger` or `success`, which is a neutral one by default. */
    countColor?: UtilityColor;
    /** Called when a segment of a `segmented` control is chosen, with its value. */
    onChange?: (value: string, e: Event) => void;
    /**
     * Whether a `toggle` button is pressed. With a value, the button keeps its state itself, starting with the
     * value and changing when it is clicked. With a function, the state is the one of the application: the
     * function is called for it when the button is created, clicked, and when the toolbar updates its interface,
     * and {@link onToggle} is what changes it.
     */
    pressed?: boolean | (() => boolean);
    /** Whether a `switch` is on, which is a value or a function like {@link pressed}. */
    checked?: boolean | (() => boolean);
    /**
     * Called when a `toggle` button or a `switch` is clicked, with its new state: whether it is pressed, or on.
     */
    onToggle?: (value: boolean, e: MouseEvent & { currentTarget: EventTarget & HTMLElement }) => void;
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
    /**
     * Optional hotkey binding, e.g. "alt+n", or several for the same button, e.g. ["mod+s", "alt+a"], of which the
     * first is the one to tell users. "mod" is Ctrl, or Command on a Mac. When several buttons have the same hotkey, it is
     * for the one that is shown, and that has it earlier in its list if more than one is. So a later one in the list is
     * also for when the button that has it as its first one is not there.
     */
    hotkey?: string | string[];
    /**
     * Whether what the browser does for the hotkey is allowed when the button is clicked by it, e.g. its save dialog
     * for Ctrl+S, which is prevented otherwise.
     */
    hotkeyAllowDefault?: boolean;
    /** Optional context element to which the hotkey is bound. */
    hotkeyContext?: any;
    /** Whether (and where) a separator should be rendered before the button. */
    separator?: (false | true | 'left' | 'right' | 'both');
    /**
     * Puts the button into the actions menu of its toolbar, a menu button at the end of the toolbar that is there
     * while it has an item to show: always when true, or while the toolbar is narrower than a width, e.g. `md`.
     * The `inActionsMenu` option of the toolbar can tell it for all its buttons instead. It has no effect on a
     * `menu` or `split` button. A `toggle` button or `switch` is an item with a check mark there, and a
     * `segmented` control is an item for each of its segments, the one that is on with a check mark.
     */
    inActionsMenu?: ToolButtonInActionsMenu;
    /**
     * Where a dialog puts the button: in its `toolbar` by default, or in its `footer`, e.g. its save and cancel
     * buttons. A toolbar that is not the one of a dialog ignores it.
     */
    placement?: "toolbar" | "footer";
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

/** Hides, disables and updates the element of a button or menu item as its `visible` and `disabled` tell. */
function bindButtonState(el: HTMLElement, tb: ToolButtonProps): void {
    const btn = Fluent(el);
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
}

/** The type of a button: the one it tells, or a menu when it only has items. */
function toolButtonType(tb: ToolButtonProps): ToolButtonType {
    return tb.type ?? (tb.items ? "menu" : "button");
}

/** Whether a button opens a menu of its items. */
function hasToolButtonMenu(tb: ToolButtonProps): boolean {
    const type = toolButtonType(tb);
    return type === "menu" || type === "split";
}

/** The two buttons of a `stepper`. */
function stepperItems(tb: ToolButtonProps): ToolButton[] {
    return (tb.items ?? []).filter(x => x).slice(0, 2);
}

/** Whether a button is a toggle or a switch, which has a state. */
function isToolButtonToggle(tb: ToolButtonProps): boolean {
    return tb.type === "toggle" || tb.type === "switch";
}

/**
 * The states of the toggle buttons and switches by their definitions, and what shows it on their elements: a button
 * that is in the actions menu below a width has two, the button and its item.
 */
const toggleStates = new WeakMap<ToolButtonProps, { value: boolean, renders: Map<HTMLElement, (value: boolean) => void> }>();

function toggleValueOf(tb: ToolButtonProps): boolean | (() => boolean) {
    return tb.type === "switch" ? tb.checked : tb.pressed;
}

/** Returns whether a toggle button is pressed, or a switch is on. */
function getToggleState(tb: ToolButtonProps): boolean {
    const source = toggleValueOf(tb);
    if (typeof source === "function")
        return !!source();
    return toggleStates.get(tb)?.value ?? !!source;
}

/** Shows the state of a toggle button or switch on all its elements. */
function renderToggleState(tb: ToolButtonProps): void {
    const state = toggleStates.get(tb);
    if (!state)
        return;
    const value = getToggleState(tb);
    state.renders.forEach((render, el) => el.isConnected || el.parentNode ? render(value) : state.renders.delete(el));
}

/** Sets the state of a toggle button or switch that keeps it itself, and shows it. */
function setToggleState(tb: ToolButtonProps, value: boolean): void {
    const state = toggleStates.get(tb);
    if (!state)
        return;
    if (typeof toggleValueOf(tb) !== "function")
        state.value = !!value;
    renderToggleState(tb);
}

/**
 * Makes an element one of a toggle button or switch: it shows the state with the render function, also when the
 * toolbar updates its interface, and the function returned is what a click on it calls.
 */
function bindToggle(el: HTMLElement, tb: ToolButtonProps, render: (value: boolean) => void): (e: any) => void {
    let state = toggleStates.get(tb);
    if (!state) {
        const source = toggleValueOf(tb);
        toggleStates.set(tb, state = { value: typeof source === "function" ? false : !!source, renders: new Map() });
    }
    state.renders.set(el, render);
    render(getToggleState(tb));
    Fluent.on(el, "updateInterface", () => render(getToggleState(tb)));
    return e => {
        const value = !getToggleState(tb);
        if (typeof toggleValueOf(tb) !== "function")
            state.value = value;
        tb.onToggle?.(value, e);
        renderToggleState(tb);
    };
}

/**
 * What is chosen in the `segmented` controls by their definitions, and what shows it on their elements: the control,
 * and its items in the actions menu.
 */
const segmentedStates = new WeakMap<ToolButtonProps, { value: string, renders: Map<HTMLElement, (value: string) => void> }>();

/** The value of a segment of a `segmented` control. */
function segmentValue(seg: ToolButtonProps): string {
    return typeof seg.value === "string" ? seg.value : (seg.action ?? "");
}

function segmentCount(seg: ToolButtonProps): number | string {
    return typeof seg.count === "function" ? seg.count() : seg.count;
}

/** Returns the value of the segment of a `segmented` control that is on. */
function getSegmentedValue(tb: ToolButtonProps): string {
    if (typeof tb.value === "function")
        return tb.value();
    const state = segmentedStates.get(tb);
    return state ? state.value : tb.value;
}

/** Shows what is chosen in a `segmented` control on all its elements. */
function renderSegmentedValue(tb: ToolButtonProps): void {
    const state = segmentedStates.get(tb);
    if (!state)
        return;
    const value = getSegmentedValue(tb);
    state.renders.forEach((render, el) => el.isConnected || el.parentNode ? render(value) : state.renders.delete(el));
}

/** Sets what is chosen in a `segmented` control that keeps it itself, and shows it. */
function setSegmentedValue(tb: ToolButtonProps, value: string): void {
    const state = segmentedStates.get(tb);
    if (!state)
        return;
    if (typeof tb.value !== "function")
        state.value = value;
    renderSegmentedValue(tb);
}

/**
 * Makes an element one of a `segmented` control: it shows what is chosen with the render function, also when the
 * toolbar updates its interface, and the function returned is what choosing a segment on it calls.
 */
function bindSegmented(el: HTMLElement, tb: ToolButtonProps, render: (value: string) => void): (value: string, e: Event) => void {
    let state = segmentedStates.get(tb);
    if (!state)
        segmentedStates.set(tb, state = { value: typeof tb.value === "function" ? void 0 : tb.value, renders: new Map() });
    state.renders.set(el, render);
    render(getSegmentedValue(tb));
    Fluent.on(el, "updateInterface", () => render(getSegmentedValue(tb)));
    return (value, e) => {
        if (value !== getSegmentedValue(tb)) {
            if (typeof tb.value !== "function")
                state.value = value;
            tb.onChange?.(value, e);
        }
        renderSegmentedValue(tb);
    };
}

const isOn = (value: boolean | (() => boolean), ifNull: boolean) =>
    typeof value === "function" ? !!value() : value == null ? ifNull : !!value;

/**
 * The definition of the item of a segment in the actions menu: the segment with the action of its control when it has
 * none, shown while both are visible, and disabled while one of them is.
 */
function segmentItemDef(tb: ToolButtonProps, seg: ToolButtonProps): ToolButtonProps {
    const dynamic = (a: any, b: any) => typeof a === "function" || typeof b === "function";
    return {
        ...seg,
        action: seg.action ?? tb.action,
        visible: dynamic(tb.visible, seg.visible) ? () => isOn(tb.visible, true) && isOn(seg.visible, true) :
            isOn(tb.visible, true) && isOn(seg.visible, true),
        disabled: dynamic(tb.disabled, seg.disabled) ? () => isOn(tb.disabled, false) || isOn(seg.disabled, false) :
            isOn(tb.disabled, false) || isOn(seg.disabled, false)
    };
}

/**
 * Creates the item of a segment of a `segmented` control in the actions menu of a toolbar: an item with a check mark
 * while its segment is the one that is on.
 * @param tb - The `segmented` control.
 * @param seg - The segment, one of its items.
 * @returns The created item, a `button.dropdown-item.tool-item`.
 */
export function ToolbarSegmentMenuItem(tb: ToolButtonProps, seg: ToolButtonProps): HTMLElement {
    const value = segmentValue(seg);
    const title = seg.title instanceof Node ? seg.title.cloneNode(true) : (seg.title || seg.hint);
    let choose: (value: string, e: Event) => void;
    const badge = <span class="tool-item-count" /> as HTMLElement;
    const item = <button type="button" class={["dropdown-item tool-item tool-item-check tool-item-radio", seg.cssClass]}
        title={!!seg.hint && !!seg.title && seg.hint} onClick={e => {
            if (e.currentTarget?.classList.contains("disabled")) {
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            choose(value, e);
        }}>
        {seg.icon && <i class={toolButtonIconClass(seg)} />}{title}{badge}
        <i class={["tool-item-checkmark", commonIcons.success]} />
    </button> as HTMLElement;
    item.setAttribute("role", "menuitemradio");
    item.dataset.value = value;
    const showCount = () => setSegmentedCount(badge, segmentCount(seg), seg.countColor);
    showCount();
    if (typeof seg.count === "function")
        Fluent.on(item, "updateInterface", showCount);
    choose = bindSegmented(item, tb, current => {
        item.classList.toggle("checked", current === value);
        item.setAttribute("aria-checked", "" + (current === value));
    });
    bindButtonState(item, segmentItemDef(tb, seg));
    return item;
}

let segmentedCounter = 0;

/** Creates a `segmented` control of a toolbar. */
function ToolbarSegmented(tb: ToolButtonProps): HTMLElement {
    const segs = (tb.items ?? []).filter(x => x);
    let choose: (value: string, e: Event) => void;
    const label = tb.hint || (typeof tb.title === "string" ? tb.title : null);
    const group = Segmented({
        name: "s_tool_segmented_" + (++segmentedCounter),
        label,
        items: segs.map(seg => ({
            value: segmentValue(seg),
            text: seg.title,
            icon: seg.icon ? toolButtonIconClass(seg) : null,
            hint: seg.hint,
            count: segmentCount(seg),
            countColor: seg.countColor
        })),
        onChange: (value, e) => choose(value, e)
    });
    const node = <div class={["tool-button segmented-tool-button", tb.cssClass]} title={!!tb.hint && tb.hint}>
        {tb.title && <span class="segmented-tool-button-title">{tb.title}</span>}
        {group}
    </div> as HTMLElement;

    const inputs = Array.from(group.querySelectorAll<HTMLInputElement>(":scope > input"));
    const updateSegments = () => segs.forEach((seg, index) => {
        const input = inputs[index];
        const segLabel = input.nextElementSibling as HTMLElement;
        input.hidden = segLabel.hidden = !isOn(seg.visible, true);
        input.disabled = isOn(seg.disabled, false);
        if (typeof seg.count === "function")
            setSegmentedCount(segLabel, seg.count(), seg.countColor);
    });
    updateSegments();
    Fluent.on(node, "updateInterface", updateSegments);

    choose = bindSegmented(node, tb, value => inputs.forEach(input => input.checked = input.value === value));
    // a control that is disabled puts back what was on
    group.addEventListener("change", e => {
        if (node.classList.contains("disabled")) {
            e.stopImmediatePropagation();
            renderSegmentedValue(tb);
        }
    }, true);

    bindButtonState(node, tb);
    if (tb.ref) {
        tb.ref(node);
        delete tb.ref;
    }
    return node;
}

/**
 * Creates a `stepper` of a toolbar: a previous and a next button, which are `button.tool-step` elements with the
 * actions of its two items, joined with its text between them.
 */
function ToolbarStepper(tb: ToolButtonProps): HTMLElement {
    const steps = (tb.items ?? []).filter(x => x).slice(0, 2);
    const text = <span class="tool-step-text" aria-live="polite" /> as HTMLElement;
    const node = <div class={["tool-button stepper-tool-button", toolButtonKindClass(tb.kind), tb.cssClass]} /> as HTMLElement;
    node.setAttribute("role", "group");
    const label = tb.hint || (typeof tb.title === "string" ? tb.title : null);
    label && node.setAttribute("aria-label", label);

    steps.forEach((step, index) => {
        const label = step.hint || (typeof step.title === "string" ? step.title : null);
        const button = <button type="button" class={["tool-step", step.cssClass]} title={label} onClick={e => {
            if (node.classList.contains("disabled") || e.currentTarget?.classList.contains("disabled")) {
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            step.onClick?.(e);
        }}>
            {step.icon ? <i class={toolButtonIconClass({ ...step, kind: tb.kind ?? step.kind })} /> : step.title}
        </button> as HTMLElement;
        label && button.setAttribute("aria-label", label);
        bindButtonState(button, step);
        node.append(button);
        index === 0 && node.append(text);
    });

    const showText = () => {
        const value = typeof tb.text === "function" ? tb.text() : tb.text;
        text.textContent = value ?? "";
        text.hidden = !value;
    };
    showText();
    Fluent.on(node, "updateInterface", showText);

    bindButtonState(node, tb);
    if (tb.ref) {
        tb.ref(node);
        delete tb.ref;
    }
    return node;
}

/**
 * Creates the item of a button in the menu of a `menu` or `split` button, or in the actions menu of a toolbar.
 * @param tb - The button the item is of.
 * @returns The created item, a `button.dropdown-item.tool-item`.
 */
export function ToolbarMenuItem(tb: ToolButtonProps): HTMLElement {
    const title = tb.title instanceof Node ? tb.title.cloneNode(true) : (tb.title || tb.hint);
    const color = tb.kind && tb.kind !== "link" && tb.kind !== "outline" ? "text-" + tb.kind.replace(/^outline-/, "") : null;
    const isToggle = isToolButtonToggle(tb);
    let toggle: (e: any) => void;
    const item = <button type="button" class={["dropdown-item tool-item", isToggle && "tool-item-check", color, tb.cssClass]}
        title={!!tb.hint && !!tb.title && tb.hint} onClick={e => {
            if (e.currentTarget?.classList.contains("disabled")) {
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            toggle?.(e);
            tb.onClick?.(e);
        }}>
        {tb.icon && <i class={toolButtonIconClass(tb)} />}{title}
        {isToggle && <i class={["tool-item-checkmark", commonIcons.success]} />}
    </button> as HTMLElement;
    // the style sheet shows it at the end of the item, so it is not a part of the text of the item
    const keys = toolButtonHotkeyText(tb as ToolButton);
    if (keys)
        item.dataset.keys = keys;
    if (isToggle) {
        // a toggle button or a switch is an item with a check mark in a menu
        item.setAttribute("role", "menuitemcheckbox");
        toggle = bindToggle(item, tb, value => {
            item.classList.toggle("checked", value);
            item.setAttribute("aria-checked", "" + value);
        });
    }
    bindButtonState(item, tb);
    if (tb.ref) {
        tb.ref(item);
        delete tb.ref;
    }
    return item;
}

/**
 * Adds the item of a button to a menu, after a divider if the button has a separator, or is the first one of the
 * `danger` kind after others.
 * @param menu - The `ul.dropdown-menu` to add to.
 * @param tb - The button the item is of.
 * @returns The created item, whose parent is the `li` added to the menu.
 */
export function appendToolbarMenuItem(menu: HTMLElement, tb: ToolButtonProps & { separator?: ToolButton["separator"] }): HTMLElement {
    const last = menu.lastElementChild as HTMLElement;
    const isDanger = (el: Element) => !!el?.querySelector(":scope > .tool-item.text-danger");
    // the items of the segments of a segmented control are a group of their own
    if (last && !last.classList.contains("tool-item-divider") &&
        (tb.separator || last.dataset.group || (tb.kind === "danger" && !isDanger(last)))) {
        menu.append(<li class="tool-item-divider"><hr class="dropdown-divider" /></li>);
    }
    const item = ToolbarMenuItem(tb);
    menu.append(<li>{item}</li>);
    return item;
}

/**
 * Creates a toolbar button element from the given props.
 * @param tb - The button props.
 * @returns The created button element.
 */
export function ToolbarButton(tb: ToolButtonProps): HTMLElement {

    const type = toolButtonType(tb);
    if (type === "segmented")
        return ToolbarSegmented(tb);
    if (type === "stepper")
        return ToolbarStepper(tb);

    const hasMenu = type === "menu" || type === "split";
    const isSwitch = type === "switch";
    let toggle: (e: any) => void;

    const node = <div class={["tool-button", toolButtonKindClass(tb.kind), hasMenu && "dropdown",
        type === "menu" && "menu-tool-button", type === "split" && "split-tool-button",
        type === "toggle" && "toggle-tool-button", isSwitch && "switch-tool-button",
        tb.cssClass, tb.icon && "icon-tool-button", !tb.title && "no-text"]}
        title={!!tb.hint && tb.hint} onClick={e => {
            const target = e.target as Element;
            const disabled = e.currentTarget?.classList.contains("disabled");
            if (hasMenu && target?.closest?.(".dropdown-menu"))
                return;

            if (hasMenu && (type === "menu" || target?.closest?.(".tool-button-caret"))) {
                // the click that would open the menu of a disabled button stops here
                if (disabled) {
                    e.preventDefault();
                    e.stopPropagation();
                }
                return;
            }

            if (disabled)
                return;

            toggle?.(e);
            tb.onClick?.(e);
        }}>
        <span class={["button-inner", type === "menu" && !!tb.title && "dropdown-toggle"]}>
            {isSwitch && <><input type="checkbox" class="form-check-input s-switch" tabindex={-1} aria-hidden="true" />{" "}</>}
            {tb.icon && <><i class={toolButtonIconClass(tb)} />{" "}</>}{tb.title}
        </span>
    </div> as HTMLElement;

    if (type === "toggle" || isSwitch) {
        // the input of a switch only shows its state: the button is what is clicked and has the focus
        const input = node.querySelector<HTMLInputElement>("input.s-switch");
        node.setAttribute("role", isSwitch ? "switch" : "button");
        node.tabIndex = 0;
        if (!tb.title && tb.hint)
            node.setAttribute("aria-label", tb.hint);
        node.addEventListener("keydown", e => {
            if (e.target === node && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                node.click();
            }
        });
        toggle = bindToggle(node, tb, value => {
            if (isSwitch) {
                input.checked = value;
                node.setAttribute("aria-checked", "" + value);
            }
            else
                node.setAttribute("aria-pressed", "" + value);
            node.classList.toggle("pressed", value);
        });
    }

    if (hasMenu) {
        let toggle = node.firstElementChild as HTMLElement;
        if (type === "split") {
            toggle = <span class="tool-button-caret dropdown-toggle dropdown-toggle-split" /> as HTMLElement;
            toggle.setAttribute("aria-label", ButtonTexts.asTry().MoreActions ?? "More actions");
            node.append(toggle);
        }
        else if (!tb.title && tb.hint)
            toggle.setAttribute("aria-label", tb.hint);

        toggle.setAttribute("data-bs-toggle", "dropdown");
        // the menu is not clipped by what the toolbar is in, e.g. a dialog or a panel that scrolls
        toggle.setAttribute("data-bs-popper-config", '{"strategy":"fixed"}');
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-haspopup", "true");
        toggle.setAttribute("role", "button");
        toggle.tabIndex = 0;
        toggle.addEventListener("keydown", e => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggle.click();
            }
        });

        const menu = <ul class={["dropdown-menu", type !== "menu" || !tb.title ? "dropdown-menu-end" : null]} /> as HTMLElement;
        (tb.items ?? []).forEach(item => item && appendToolbarMenuItem(menu, item));
        node.append(menu);
    }

    bindButtonState(node, tb);

    if (tb.ref) {
        tb.ref(node);
        delete tb.ref;
    }
    return node;
}

/**
 * Makes a button one that the keyboard can reach and press; a menu, a toggle button and the others that have parts of
 * their own already are, except the main part of a split button.
 */
function makeTabStop(button: HTMLElement, tb: ToolButtonProps): void {
    const type = toolButtonType(tb);
    if (type !== "button" && type !== "split")
        return;
    const target = type === "split" ? button.firstElementChild as HTMLElement : button;
    target.tabIndex = 0;
    target.setAttribute("role", "button");
    if (!tb.title && tb.hint)
        target.setAttribute("aria-label", tb.hint);
    const showDisabled = () => button.classList.contains("disabled") ? target.setAttribute("aria-disabled", "true") : target.removeAttribute("aria-disabled");
    showDisabled();
    Fluent.on(button, "updateInterface", showDisabled);
    target.addEventListener("keydown", e => {
        if (e.target === target && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            target.click();
        }
    });
}

/**
 * Options for configuring a {@link Toolbar}.
 */
export interface ToolbarOptions {
    /**
     * Whether the Tab key goes to the buttons, and Enter and Space press them, e.g. for the actions at the top of a page.
     * It is off by default, so that Tab goes from a field of a dialog to the next one, and the buttons have hotkeys.
     */
    tabStops?: boolean;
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
    /**
     * Tells which buttons go into the actions menu of the toolbar, instead of the `inActionsMenu` of each button,
     * e.g. for the dialogs of an application to have their delete, clone and localization buttons there. What it
     * returns is used unless it is undefined, which leaves it to the button.
     */
    inActionsMenu?: (tb: ToolButton) => ToolButtonInActionsMenu | null | undefined;
    /**
     * Changes the button of the actions menu, e.g. its `icon`, which is `commonIcons.moreActions`, its `hint` or
     * `title`, or its `kind`.
     */
    actionsMenuButton?: Partial<ToolButton>;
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

        // the actions menu is created with the first button that goes into it, and is the last button of the toolbar
        if (this.actionsMenu?.parentNode && this.actionsMenu.parentNode.parentNode === this.domNode)
            group.append(this.actionsMenu);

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
    /** The button of the actions menu, once a button went into it. */
    declare private actionsMenu: HTMLElement;
    /** The buttons that go into the actions menu below a width, with their items there. */
    declare private collapsibles: { button: HTMLElement, items: HTMLElement[], width: number }[];
    declare private segmentedGroups: number;
    declare private segmentedInMenu: ToolButton[];
    declare private resizeObserver: ResizeObserver;

    /**
     * Returns the buttons of the toolbar and the items of their menus, which are the elements that are hidden,
     * disabled and updated by their actions.
     */
    protected getActionElements(): HTMLElement[] {
        const result = this.getButtonElements('.tool-button');
        result.slice().forEach(button => button.querySelectorAll<HTMLElement>(".tool-item, .tool-step").forEach(item => result.push(item)));
        return result;
    }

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
        this.getActionElements().forEach(el => Fluent.off(el, 'click'));
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.collapsibles = null;
        this.actionsMenu = null;
        this.movedButtons?.forEach(el => el.remove());
        this.movedButtons = null;
        this.actionReasons = null;
        this.actionOverrides = null;
        this.buttonDefs = null;
        this.appliedStates = null;
        this.boundHotkeys = null;
        this.destroyMouseTrap();

        super.destroy();
    }

    private destroyMouseTrap() {
        if (!this.mouseTrap)
            return;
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

    /** The buttons with a hotkey and the elements it clicks, to bind them again in {@link setHotkeyContext}. */
    declare private boundHotkeys: [ToolButton, HTMLElement[]][];

    /**
     * Changes the element that the hotkeys of the buttons work in, see `ToolbarOptions.hotkeyContext`, e.g. to the modal
     * or the panel of a dialog, which is created after its toolbar.
     * @param context - The element.
     */
    setHotkeyContext(context: Element): void {
        if (this.options.hotkeyContext === context)
            return;
        this.options.hotkeyContext = context;
        const bound = this.boundHotkeys;
        if (!bound)
            return;
        this.destroyMouseTrap();
        this.boundHotkeys = null;
        bound.forEach(([tb, elements]) => this.bindHotkey(tb, elements));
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

        const inMenu = this.inActionsMenu(tb);
        if (inMenu === true) {
            // it is only an item of the actions menu, or an item for each segment of a segmented control
            const items = this.addActionsMenuItems(tb);
            if (tb.type === "segmented")
                (this.segmentedInMenu ??= []).push(tb);
            else if (tb.type === "stepper")
                stepperItems(tb).forEach((step, index) => items[index] && this.bindHotkey(step, [items[index]]));
            else
                this.bindHotkey(tb, items);
            this.syncMenus();
            return items[0];
        }

        const button = ToolbarButton(tb);
        this.options.tabStops && makeTabStop(button, tb);
        (this.buttonDefs ??= new WeakMap()).set(button, tb);
        // a button whose action is hidden or disabled already starts so
        this.applyActionStates(button);

        const elements = [button];
        // the two buttons of a stepper are found, hidden and disabled by their own actions
        const steps = tb.type === "stepper" ? Array.from(button.querySelectorAll<HTMLElement>(":scope > .tool-step")) : [];
        steps.forEach((el, index) => {
            this.buttonDefs.set(el, stepperItems(tb)[index]);
            this.applyActionStates(el);
        });
        if (tb.items && hasToolButtonMenu(tb)) {
            const items = Array.from(button.querySelectorAll<HTMLElement>(":scope > .dropdown-menu .tool-item"));
            tb.items.filter(x => x).forEach((def, index) => {
                const item = items[index];
                if (!item)
                    return;
                this.buttonDefs.set(item, def);
                this.applyActionStates(item);
                this.bindHotkey(def, [item]);
            });
        }

        this.options.buttonElement?.(button, tb);

        if (button.parentNode) {
            (this.movedButtons ??= []).push(button);
        }
        else {
            if (tb.separator === 'right' || tb.separator === 'both') {
                container.appendChild(<div class="separator" />);
            }

            container.append(button);
            // the actions menu stays the last button of its group
            if (this.actionsMenu && this.actionsMenu !== button && this.actionsMenu.parentNode === container)
                container.append(this.actionsMenu);
        }

        if (inMenu === "narrow") {
            // both are there, and the style sheet shows the one or the other by the width of the title bar
            const items = this.addActionsMenuItems(tb);
            elements.push(...items);
            button.classList.add("in-menu-when-narrow");
            items.forEach(item => item.parentElement.classList.add("tool-item-when-narrow"));
            this.syncMenus();
        }
        else if (inMenu) {
            const items = this.addActionsMenuItems(tb);
            elements.push(...items);
            (this.collapsibles ??= []).push({ button, items, width: typeof inMenu === "number" ? inMenu : actionsMenuWidths[inMenu] });
            if (!this.resizeObserver && typeof ResizeObserver !== "undefined") {
                // moving buttons changes the size of the toolbar again, which is not to be done while its size is
                // being told, so it waits for the next frame
                let frame = 0;
                this.resizeObserver = new ResizeObserver(() => {
                    frame ||= requestAnimationFrame(() => {
                        frame = 0;
                        this.updateActionsMenu();
                    });
                });
                this.resizeObserver.observe(this.domNode);
            }
            this.updateActionsMenu();
        }
        else
            this.syncMenus();

        if (tb.type === "stepper") {
            // each of the two has its hotkey, for its button, or its item in the actions menu while that is shown
            const items = elements.slice(1);
            stepperItems(tb).forEach((step, index) => this.bindHotkey(step, [steps[index], items[index]].filter(x => x)));
        }
        else if (tb.type !== "segmented")
            this.bindHotkey(tb, elements);
        return button;
    }

    /** Whether the button goes into the actions menu, as the option of the toolbar or the button itself tells. */
    private inActionsMenu(tb: ToolButton): ToolButtonInActionsMenu {
        if (tb.action === CommonActionKeys.ActionsMenu || hasToolButtonMenu(tb))
            return false;

        const value = this.options.inActionsMenu?.(tb);
        const result = value !== undefined ? value : tb.inActionsMenu;
        if (result === true || typeof result === "number" || result === "narrow")
            return result;

        return result && actionsMenuWidths[result] ? result : false;
    }

    /**
     * Adds the item of a button to the actions menu, which is created with its first item. A segmented control has
     * an item for each of its segments.
     */
    private addActionsMenuItems(tb: ToolButton): HTMLElement[] {
        if (!this.actionsMenu) {
            this.actionsMenu = this.createButton(this.domNode.querySelector(":scope > .tool-group:last-of-type") ?? this.domNode, {
                type: "menu",
                action: CommonActionKeys.ActionsMenu,
                cssClass: "actions-menu-button",
                icon: commonIcons.moreActions,
                hint: ButtonTexts.asTry().MoreActions ?? "More actions",
                items: [],
                ...this.options.actionsMenuButton
            });
        }

        const menu = this.actionsMenu.querySelector<HTMLElement>(":scope > .dropdown-menu");
        this.buttonDefs ??= new WeakMap();
        if (tb.kind !== "danger") {
            // the items of the danger kind at the end of the menu, e.g. Delete, stay its last items: an item added
            // after them, e.g. by an addon of a dialog, goes before them
            const danger: Element[] = [];
            let last = menu.lastElementChild;
            while (last?.querySelector(":scope > .tool-item.text-danger")) {
                danger.unshift(last);
                last = last.previousElementSibling;
            }
            if (danger.length) {
                if (last?.classList.contains("tool-item-divider"))
                    last.remove();
                danger.forEach(x => x.remove());
                try {
                    return this.addActionsMenuItems(tb);
                }
                finally {
                    menu.lastElementChild && menu.append(<li class="tool-item-divider"><hr class="dropdown-divider" /></li>);
                    menu.append(...danger);
                }
            }
        }

        if (tb.type === "stepper") {
            // an item for each of its two buttons
            return stepperItems(tb).map(step => {
                const def = { ...segmentItemDef(tb, step), action: step.action, title: step.title || step.hint, hint: null as string, ref: null as any };
                const item = appendToolbarMenuItem(menu, def);
                this.buttonDefs.set(item, def);
                this.applyActionStates(item);
                return item;
            });
        }

        if (tb.type === "segmented") {
            const group = "segmented" + (this.segmentedGroups = (this.segmentedGroups ?? 0) + 1);
            return (tb.items ?? []).filter(x => x).map((seg, index) => {
                const last = menu.lastElementChild;
                if (index === 0 && last && !last.classList.contains("tool-item-divider"))
                    menu.append(<li class="tool-item-divider"><hr class="dropdown-divider" /></li>);
                const item = ToolbarSegmentMenuItem(tb, seg);
                const li = <li>{item}</li> as HTMLElement;
                li.dataset.group = group;
                menu.append(li);
                this.buttonDefs.set(item, segmentItemDef(tb, seg));
                this.applyActionStates(item);
                return item;
            });
        }

        const item = appendToolbarMenuItem(menu, tb);
        this.buttonDefs.set(item, tb);
        this.applyActionStates(item);
        return [item];
    }

    /** The width the buttons that are `inActionsMenu` below a width are compared with, which is the one of the toolbar. */
    protected getAvailableWidth(): number {
        return this.domNode?.offsetWidth ?? 0;
    }

    /**
     * Moves the buttons that are `inActionsMenu` below a width into the actions menu, or out of it, by the width of
     * the toolbar now. The toolbar calls it when its size changes.
     */
    updateActionsMenu(): void {
        if (!this.domNode)
            return;

        if (this.collapsibles?.length) {
            const width = this.getAvailableWidth();
            for (const c of this.collapsibles) {
                // a toolbar that is not shown yet has no width, and its buttons stay where they are until it is
                const collapsed = width > 0 && width < c.width;
                c.button.classList.toggle("in-actions-menu", collapsed);
                c.items.forEach(item => (item.parentElement as HTMLElement).hidden = !collapsed);
            }
        }

        this.syncMenus();
    }

    /**
     * Hides the dividers of the menus that have no item shown before or after them, and the menu buttons none of
     * whose items is shown.
     */
    private syncMenus(): void {
        const isHidden = (el: HTMLElement) => el.hidden || el.classList.contains("hidden") || el.style.display === "none";
        for (const button of this.getButtonElements(".tool-button.dropdown")) {
            const menu = button.querySelector<HTMLElement>(":scope > .dropdown-menu");
            if (!menu)
                continue;

            // the items that are only shown in a narrow title bar, see the "narrow" of `ToolButtonInActionsMenu`, are
            // shown or not by the style sheet, so what is shown is told for both: a divider or a menu button that
            // is only needed with them gets a class the style sheet hides it by otherwise
            const tell = (narrow: boolean) => {
                const dividers = new Set<HTMLElement>();
                let shown = 0, sinceDivider = 0, pending: HTMLElement = null;
                for (const li of Array.from(menu.children) as HTMLElement[]) {
                    if (li.classList.contains("tool-item-divider")) {
                        pending = shown > 0 ? li : null;
                        sinceDivider = 0;
                        continue;
                    }

                    const item = li.firstElementChild as HTMLElement;
                    if (li.hidden || !item || isHidden(item) || (!narrow && li.classList.contains("tool-item-when-narrow")))
                        continue;

                    if (pending && sinceDivider === 0)
                        dividers.add(pending);
                    shown++;
                    sinceDivider++;
                }
                return { dividers, shown };
            };

            const narrow = tell(true), wide = tell(false);
            for (const li of Array.from(menu.children) as HTMLElement[]) {
                if (!li.classList.contains("tool-item-divider"))
                    continue;
                li.hidden = !narrow.dividers.has(li);
                li.classList.toggle("tool-item-when-narrow", narrow.dividers.has(li) && !wide.dividers.has(li));
            }

            button.classList.toggle("no-items", narrow.shown === 0);
            button.classList.toggle("no-items-when-wide", narrow.shown > 0 && wide.shown === 0);
        }
    }

    /** Binds the hotkey of a button to the first of its elements that is shown: the button, or its item in a menu. */
    private bindHotkey(tb: ToolButton, elements: HTMLElement[]): void {
        if (!tb.hotkey?.length || window['Mousetrap' as any] == null)
            return;

        (this.boundHotkeys ??= []).push([tb, elements]);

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

        this.mouseTrap.bind(tb.hotkey, (e?: Event, key?: string) => {
            // a key that an editor has used for itself is not a hotkey, e.g. Ctrl+Enter in a rich text editor
            if (e?.defaultPrevented)
                return undefined;
            const button = this.clickHotkeyButton(key ?? [].concat(tb.hotkey)[0]);
            // false prevents what the browser does for the key, e.g. its save dialog for Ctrl+S
            return !button || button.hotkeyAllowDefault ? undefined : false;
        });
    }

    /**
     * Clicks the button that a hotkey is for, as when the key is pressed, see {@link getHotkeyButton}.
     * @param key - The hotkey, as it is in the `hotkey` of the button, e.g. "mod+s".
     * @returns The button that is clicked, or null when there is none.
     */
    public clickHotkeyButton(key: string): ToolButton | null {
        const found = this.findHotkeyButton(key);
        found && Fluent.trigger(found[1], "click");
        return found?.[0] ?? null;
    }

    /**
     * Returns the button that a hotkey is for now: of the buttons that have it, the first one that is shown, itself or as
     * an item of a menu.
     * @param key - The hotkey, as it is in the `hotkey` of the button, e.g. "mod+s".
     * @returns The button, or null when there is none.
     */
    public getHotkeyButton(key: string): ToolButton | null {
        return this.findHotkeyButton(key)?.[0] ?? null;
    }

    private findHotkeyButton(key: string): [ToolButton, HTMLElement] | null {
        const isShown = (el: HTMLElement) => getComputedStyle(el).display !== "none" && !el.classList.contains("in-actions-menu") &&
            !(el.classList.contains("no-items") && el.classList.contains("menu-tool-button"));
        const shownOf = (els: HTMLElement[]) => els.find(el => el.classList.contains("tool-step") ? isShown(el) && isShown(el.parentElement) :
            !el.classList.contains("tool-item") ? isShown(el) :
            isShown(el) && !(el.parentElement as HTMLElement)?.hidden && isShown(el.closest<HTMLElement>(".tool-button") ?? el));
        // Mousetrap has one callback for a key, the last one that is bound, so it looks at all the buttons that have the key
        const keyIndex = (x: ToolButton, key: string) => [].concat(x.hotkey).indexOf(key);
        const candidates = (this.boundHotkeys ?? []).filter(([x]) => keyIndex(x, key) >= 0).reverse()
            .sort(([a], [b]) => keyIndex(a, key) - keyIndex(b, key));
        for (const [button, elements] of candidates) {
            const target = shownOf(elements);
            if (target)
                return [button, target];
        }
        return null;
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

        return Fluent(this.getButtonElements('div.tool-button.' + className)[0] ??
            // a button that is only in the actions menu is its item there
            this.getActionElements().find(el => el.matches('.tool-item.' + className)) ?? null);
    }

    /**
     * Triggers an `updateInterface` event on all buttons so dynamic
     * visibility/disabled functions are re-evaluated, and then hides and disables the ones whose action is hidden or
     * disabled, see {@link setActionHidden} and {@link setActionDisabled}.
     * @param actions - Only updates the buttons of these actions, e.g. when what the others depend on did not change.
     */
    updateInterface(actions?: string[]) {
        this.getActionElements().forEach(el => {
            if (actions && !actions.includes(el.dataset.action))
                return;
            Fluent.trigger(el, 'updateInterface', { bubbles: false });
            this.applyActionStates(el);
        });
        this.syncMenus();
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

    /**
     * Whether the toggle button with the given action is pressed, or the switch with it is on.
     * @param action - The action of the button.
     */
    isActionPressed(action: ActionKey): boolean {
        const tb = this.findToggle(action);
        return !!tb && getToggleState(tb);
    }

    /**
     * Presses or releases the toggle button with the given action, or turns the switch with it on or off, without
     * calling its `onToggle`. It is for a button that keeps its state itself; one whose `pressed` or `checked` is a
     * function shows what the function returns again.
     * @param action - The action of the button.
     * @param pressed - Whether it is pressed, or on.
     */
    setActionPressed(action: ActionKey, pressed: boolean): void {
        const tb = this.findToggle(action);
        tb && setToggleState(tb, pressed);
    }

    /**
     * Returns the value of the segment that is on in the `segmented` control with the given action.
     * @param action - The action of the control.
     */
    getActionValue(action: ActionKey): string {
        const tb = this.findSegmented(action);
        return tb ? getSegmentedValue(tb) : void 0;
    }

    /**
     * Chooses a segment of the `segmented` control with the given action, without calling its `onChange`. It is for a
     * control that keeps what is chosen itself; one whose `value` is a function shows what the function returns again.
     * @param action - The action of the control.
     * @param value - The value of the segment.
     */
    setActionValue(action: ActionKey, value: string): void {
        const tb = this.findSegmented(action);
        tb && setSegmentedValue(tb, value);
    }

    private findSegmented(action: string): ToolButton {
        for (const el of this.getButtonElements(".tool-button.segmented-tool-button")) {
            const tb = el.dataset.action === action ? this.buttonDefs?.get(el) : null;
            if (tb)
                return tb;
        }
        // one that is only in the actions menu
        for (const tb of this.segmentedInMenu ?? []) {
            if (tb.action === action)
                return tb;
        }
        return null;
    }

    private findToggle(action: string): ToolButton {
        for (const el of this.getActionElements()) {
            const tb = el.dataset.action === action ? this.buttonDefs?.get(el) : null;
            if (tb && isToolButtonToggle(tb))
                return tb;
        }
        return null;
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

        this.getActionElements().forEach(el => el.dataset.action === action && this.applyActionStates(el));
        this.syncMenus();
        Fluent.trigger(this.domNode, "actionStateChange", { bubbles: false });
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