import { bindThis } from "@serenity-is/domwise";
import { getjQuery, isBS3, isBS5Plus } from "./environment";
import { closeDialogOnEscape, isEscapePressed, topDialog } from "./dialog-escape";
import { Fluent } from "./fluent";
import { htmlEncode, sanitizeHtml, type RenderableContent } from "./html";
import { iconClassName, type IconClassName } from "./icons";
import { localText } from "./localtext";
import { isArrayLike, isPromiseLike, omitUndefined } from "./system";
import { getWindowHistory } from "./services";

/**
 * Options that describe a single button rendered in a {@link Dialog} footer.
 * @remarks
 * Buttons are rendered as Bootstrap `btn` or jQuery UI button elements depending
 * on the active dialog provider. When {@link DialogButton.result} is set and the
 * click handler does not cancel the event, the dialog automatically closes with
 * that result code.
 */
export interface DialogButton {
    /** Visible caption rendered inside the button. Defaults to a localized value when created via helper factories. */
    text?: string;
    /** Tooltip / `title` attribute shown on hover. */
    hint?: string;
    /** Optional icon displayed before the text; resolved via {@link iconClassName}. */
    icon?: IconClassName;
    /**
     * Click handler invoked when the button is activated.
     * @param e - The originating mouse event.
     * @returns `false` to prevent the automatic close, or a `Promise` that resolves to `false` to cancel asynchronously.
     */
    click?: (e: MouseEvent) => void | false | Promise<void | false>;
    /** Additional CSS class(es) added to the button element (e.g. `"btn-primary"`, `"btn-danger"`). */
    cssClass?: string;
    /**
     * Result code assigned to the dialog when this button is clicked.
     * The value is stored in `dataset.dialogResult` and passed to `onClose` handlers.
     * If set and the click handler does not call `preventDefault()` / return `false`, the dialog closes automatically.
     */
    result?: string;
    /**
     * Whether this is the default button of the dialog, which has the focus when the dialog opens, so that Enter or
     * Space presses it. The first button that has it set is the one. The message dialogs, e.g. `alertDialog` and
     * `confirmDialog`, make their first button the default when none of their buttons has it set; for a confirmation
     * of something that can't be undone, see {@link ConfirmDialogOptions.defaultButton}.
     */
    default?: boolean;
}

/**
 * Identifies the underlying UI provider that backs a {@link Dialog} instance.
 * - `"bsmodal"` — Bootstrap modal (`.modal`).
 * - `"uidialog"` — jQuery UI dialog (`.ui-dialog`).
 * - `"panel"` — Inline Serenity panel (`.s-Panel`).
 */
export type DialogProviderType = "bsmodal" | "uidialog" | "panel";

/**
 * Options that configure a {@link Dialog} instance across all providers.
 * @remarks
 * The dialog provider is chosen automatically from {@link DialogOptions.preferPanel},
 * {@link DialogOptions.preferBSModal}, and feature detection (`hasBSModal()` / `hasUIDialog()`).
 * Provider-specific options can be injected via {@link DialogOptions.providerOptions}.
 */
export interface DialogOptions {
    /** When `true`, {@link Dialog.dispose} is called automatically on close. @defaultValue `true` */
    autoDispose?: boolean;
    /** When `true`, the dialog opens immediately after construction. @defaultValue `true` */
    autoOpen?: boolean;
    /** Backdrop behavior for Bootstrap modals; `"static"` prevents closing on outside click. @defaultValue `false` */
    backdrop?: boolean | "static"
    /** Buttons rendered in the dialog footer. */
    buttons?: DialogButton[];
    /**
     * Vertically centers a Bootstrap modal via `modal-dialog-centered`. When `false`, the modal is anchored at the
     * `--s-modal-top` theme token, so it grows downwards instead of moving as its content changes; combine with
     * {@link scrollable} to scroll its body once it reaches the bottom of the viewport. @defaultValue `true`
     */
    centered?: boolean;
    /** Whether to render the header close (`×` / `btn-close`) button. @defaultValue `true` */
    closeButton?: boolean;
    /**
     * Whether pressing <kbd>Escape</kbd> closes the dialog, for a panel too. It does not while something else uses the key,
     * e.g. an open list, calendar or menu, or a cell that is edited. @defaultValue `true` for a dialog with a close button
     */
    closeOnEscape?: boolean;
    /** Extra CSS class(es) added to the root dialog element (`.modal`, `.ui-dialog`, or `.s-Panel`). */
    dialogClass?: string;
    /** Body element or a callback that populates the freshly created body element. Array-like values are treated as the content node. */
    element?: HTMLElement | ArrayLike<HTMLElement> | ((element: HTMLElement) => void);
    /** Enables fade animation for Bootstrap modals. @defaultValue `false` for message dialogs, `true` otherwise */
    fade?: boolean;
    /**
     * Fixed height of a Bootstrap modal: `"md"`, `"lg"` and `"xl"` take the `--s-modal-height-md`,
     * `--s-modal-height-lg` and `--s-modal-height-xl` theme tokens, `"full"` the height of the viewport. A modal with a fixed height keeps its size and position
     * while its content changes, and its body scrolls. The height is capped to the viewport, and a fullscreen modal
     * keeps its full height. `"auto"`, or leaving it unset, sizes the modal to its content. Only effective for
     * Bootstrap modals. @defaultValue `undefined` (auto)
     */
    height?: "auto" | "md" | "lg" | "xl" | "full";
    /** Applies a `modal-fullscreen[-{breakpoint}-down]` class. Only effective for Bootstrap modals. */
    fullScreen?: boolean | "sm-down" | "md-down" | "lg-down" | "xl-down" | "xxl-down",
    /** jQuery UI `modal` flag. Retained for backward compatibility; does not affect Bootstrap modals. */
    modal?: boolean;
    /** Callback invoked after the dialog is opened. */
    onOpen?: (e?: Event) => void;
    /** Callback invoked after the dialog is closed, receiving the result code. */
    onClose?: (result: string, e?: Event) => void;
    /** When both providers are available, prefer Bootstrap modal over jQuery UI dialog. @defaultValue `true` */
    preferBSModal?: boolean;
    /** Force inline panel mode even when modal / jQuery UI providers are available. */
    preferPanel?: boolean;
    /** Returns provider-specific options merged into the underlying call (Bootstrap modal options or jQuery UI dialog options). @param type - Resolved provider type. @param opt - The resolved dialog options. @returns Provider-specific options object. */
    providerOptions?: (type: DialogProviderType, opt: DialogOptions) => any;
    /** Makes the Bootstrap modal body scrollable via `modal-dialog-scrollable`. */
    scrollable?: boolean;
    /** Bootstrap modal size. @defaultValue `"lg"` for regular dialogs, `"md"` for message dialogs */
    size?: "sm" | "md" | "lg" | "xl";
    /** Title shown in the dialog header: a text, or an element, e.g. a text with a badge after it. */
    title?: RenderableContent;
    /** A short subtitle shown under the title, see `Dialog.subtitle`. */
    subtitle?: RenderableContent;
    /** Initial width in pixels; only used by the jQuery UI dialog provider. */
    width?: number;
}

/** Gives the titles of the modals their IDs, as their names for screen readers. */
let modalCount = 0;

/**
 * Unified wrapper over jQuery UI dialogs, Bootstrap modals, and Serenity inline panels.
 * @remarks
 * Provider selection is automatic: `preferPanel` wins, otherwise jQuery UI vs. Bootstrap
 * is chosen via {@link hasUIDialog}, {@link hasBSModal}, and `preferBSModal`.
 * Lifecycle events (`panel*`, `dialog*`, `show.bs.modal` / `hide.bs.modal`) are normalized
 * so that {@link Dialog.onOpen} / {@link Dialog.onClose} work uniformly across providers.
 * @example
 * ```ts
 * const dlg = new Dialog({
 *   title: "Hello",
 *   element: el => el.append("Content"),
 *   buttons: [okDialogButton(), cancelDialogButton()]
 * });
 * dlg.onClose(result => console.log(result));
 * ```
 */
export class Dialog {

    declare private el: HTMLElement;
    declare private dialogResult: string;
    /** When the buttons whose promises are not settled yet were clicked. */
    declare private pendingClicks: WeakMap<DialogButton, { time: number }>;

    /**
     * Creates a new dialog.
     * @param opt - Configuration for the dialog; merged over {@link Dialog.defaults}.
     * @param create - When `false`, skips DOM creation and only binds to an existing element. Used internally by {@link Dialog.getInstance}.
     * @remarks
     * The concrete provider (panel / jQuery UI / Bootstrap) is resolved from availability
     * and `preferPanel` / `preferBSModal` flags.
     */
    constructor(opt?: DialogOptions);
    constructor(opt?: DialogOptions, create = true) {

        if (isArrayLike(opt?.element))
            this.el = opt.element[0];
        else if (typeof opt?.element !== "function")
            this.el = opt?.element;
        this.dialogResult = this.el?.dataset.dialogResult;

        if (!create) {
            return;
        }

        this.el ??= document.createElement("div");
        opt = Object.assign({}, Dialog.defaults, omitUndefined(opt));
        if (opt.closeOnEscape === void 0 && opt.closeButton)
            opt.closeOnEscape = true;
        if (typeof opt.element === "function")
            opt.element(this.el);

        if (this.el.hidden &&
            typeof opt.element !== "function")
            this.el.hidden = false;

        if (opt.preferPanel || (!hasBSModal() && !hasUIDialog()))
            this.createPanel(opt);
        else if (hasUIDialog() && (!hasBSModal() || !opt.preferBSModal))
            this.createUIDialog(opt);
        else {
            this.createBSModal(opt);
        }

        if (opt.onOpen)
            this.onOpen(opt.onOpen);

        if (opt.onClose)
            this.onClose(opt.onClose);

        if (opt.autoDispose)
            this.onClose(() => setTimeout(bindThis(this).dispose, 0));

        if (opt.title !== void 0) {
            this.title(opt.title);
        }

        if (opt.subtitle != null)
            this.subtitle(opt.subtitle);

        if (opt.autoOpen)
            this.open();
    }

    /** Default options applied to every {@link Dialog} before caller-supplied `opt` is merged. */
    static defaults: DialogOptions = {
        autoDispose: true,
        autoOpen: true,
        backdrop: false,
        centered: true,
        closeButton: true,
        fade: false,
        fullScreen: "md-down",
        modal: true,
        preferBSModal: true,
        size: "lg"
    }

    /** Default options applied to helper message dialogs (`alertDialog`, `confirmDialog`, etc.). */
    static messageDefaults: MessageDialogOptions = {
        autoDispose: true,
        autoOpen: true,
        backdrop: false,
        centered: true,
        closeButton: true,
        closeOnEscape: true,
        fade: true,
        fullScreen: null,
        htmlEncode: true,
        modal: true,
        preferBSModal: true,
        preWrap: true,
        size: "md"
    }

    /**
     * Gets the dialog instance for the specified element.
     * @param el The dialog body element (.s-Panel, .ui-dialog-content, or .modal-body) or the root element (.modal, .ui-dialog, .s-Panel)
     * @returns The dialog instance, or null if the element is not a dialog.
     */
    static getInstance(el: HTMLElement | ArrayLike<HTMLElement>): Dialog {
        el = getDialogContentNode(el);
        if (!el)
            return null;
        return new (Dialog as any)({ element: el }, false);
    }

    /**
     * Result code of the last button that closed the dialog.
     * @remarks Mirrors `element.dataset.dialogResult`; survives disposal via the fallback field.
     * @returns The result string (e.g. `"ok"`, `"yes"`, `"cancel"`) or `null`/`undefined` when not yet closed.
     */
    get result(): string {
        return this.el ? this.el.dataset.dialogResult : this.dialogResult;
    }

    /** Closes the dialog and reports a `null` result. @returns The dialog instance for chaining. */
    close(): this;
    /**
     * Closes the dialog with an explicit result code.
     * @param result - Value stored in `dataset.dialogResult` and passed to `onClose` handlers.
     * @returns The dialog instance for chaining.
     */
    close(result: string): this;
    close(result?: string): this {
        const el = this.el;
        setDialogResult(el, result);
        this.dialogResult = result ?? null;

        const target = getDialogEventsNode(el);
        if (!target)
            return;

        // it stays open, so the result is not for the next one that closes it, e.g. its close button
        const refused = () => {
            setDialogResult(el, null);
            this.dialogResult = null;
        };

        if (target.classList.contains("panel-body")) {
            closePanel(el);
            getDialogNode(el)?.hidden === false && refused();
        }
        else if (target.classList.contains("ui-dialog-content")) {
            const $ = getjQuery();
            $?.(el).dialog?.("close");
            target.classList.contains("ui-dialog-content") && $?.(el).dialog?.("isOpen") === true && refused();
        }
        else if (target.classList.contains("modal")) {
            if (isBS5Plus()) {
                hideBSModal(target, refused);
            } else {
                let $ = getjQuery();
                if ($?.fn?.modal)
                    $(target).modal?.("close");
            }
        }

        return this;
    }

    /**
     * Subscribes to the dialog close event.
     * @param handler - Callback invoked with the dialog result and the close event. Call `preventDefault()` on the event to cancel closing when `opt.before` is `true`.
     * @param opt - Subscription options.
     * @param opt.before - When `true`, listens to the cancellable *before-close* event (`panelbeforeclose` / `dialogbeforeclose` / `hide.bs.modal`).
     * @param opt.oneOff - When `true`, the handler is removed after the first invocation. Defaults to `true` unless `before` is `true`.
     * @returns The dialog instance for chaining.
     */

    onClose(handler: (result?: string, e?: Event) => void, opt?: { before?: boolean, oneOff?: boolean }): this {
        const target = getDialogEventsNode(this.el);
        if (!target)
            return;
        const before = opt?.before ?? false;
        const oneOff = opt?.oneOff ?? !opt?.before;
        if (target.classList.contains("panel-body"))
            listenToOwn(target, before ? "panelbeforeclose" : "panelclose", oneOff, e => handler(this.result, e));
        else if (target.classList.contains("ui-dialog-content"))
            listenToOwn(target, before ? "dialogbeforeclose" : "dialogclose", oneOff, e => handler(this.result, e));
        else if (target.classList.contains("modal"))
            listenToOwn(target, before ? "hide.bs.modal" : "hidden.bs.modal", oneOff, e => handler(this.result, e));

        return this;
    }

    /**
     * Static helper that subscribes to the close event for a dialog element that may not yet be instantiated.
     * @param el - Dialog body element (`.s-Panel`, `.ui-dialog-content`, or `.modal-body`) or an array-like wrapper.
     * @param handler - Callback invoked with the dialog result and the close event; `preventDefault()` cancels the close when `opt.before` is `true`.
     * @param opt - Subscription options.
     * @param opt.before - Listen to the cancellable *before-close* event.
     * @param opt.oneOff - Auto-remove after first invocation. Defaults to `true` unless `before` is `true`.
     */
    static onClose(el: HTMLElement | ArrayLike<HTMLElement>, handler: (result?: string, e?: Event) => void, opt?: { before?: boolean, oneOff?: boolean }) {
        const instance = Dialog.getInstance(el);
        if (instance) {
            instance.onClose(handler, opt);
            return;
        }

        const target = isArrayLike(el) ? el[0] : el;
        if (target) {
            const before = opt?.before ?? false;
            const events = [before ? "panelbeforeclose" : "panelclose", before ? "dialogbeforeclose" : "dialogclose", before ? "modalbeforeclose" : "modalclose"];
            const wrapper = (e: Event) => {
                if (isOfInnerDialog(e, target))
                    return;
                handler(Dialog.getInstance(el)?.result, e);
                if (opt?.oneOff ?? !before) {
                    events.forEach(type => Fluent.off(target, type, wrapper));
                }
            }
            // don't know which mode the dialog will be opened, so we need to listen to all events
            events.forEach(type => Fluent.on(target, type, wrapper));
        }
    }

    /**
     * Subscribes to the dialog open event.
     * @param handler - Callback invoked when the dialog is opened; `preventDefault()` cancels the open when `opt.before` is `true`.
     * @param opt - Subscription options.
     * @param opt.before - When `true`, listens to the cancellable *before-open* event (`panelbeforeopen` / `dialogbeforeopen` / `show.bs.modal`).
     * @param opt.oneOff - Auto-remove after first invocation. Defaults to `true` unless `before` is `true`.
     * @returns The dialog instance for chaining.
     */
    onOpen(handler: (e?: Event) => void, opt?: { before?: boolean, oneOff?: boolean }): this {
        const target = getDialogEventsNode(this.el);
        if (!target)
            return;
        const before = opt?.before ?? false;
        const oneOff = opt?.oneOff ?? !opt?.before;
        if (target.classList.contains("panel-body"))
            listenToOwn(target, before ? "panelbeforeopen" : "panelopen", oneOff, handler);
        else if (target.classList.contains("ui-dialog-content"))
            listenToOwn(target, before ? "dialogbeforeopen" : "dialogopen", oneOff, handler);
        else if (target.classList.contains("modal"))
            listenToOwn(target, before ? "show.bs.modal" : "shown.bs.modal", oneOff, handler);
        return this;
    }

    /**
     * Static helper that subscribes to the open event for a dialog element that may not yet be instantiated.
     * @param el - Dialog body element (`.s-Panel`, `.ui-dialog-content`, or `.modal-body`) or an array-like wrapper.
     * @param handler - Callback invoked when the dialog is opened; `preventDefault()` cancels the open when `opt.before` is `true`.
     * @param opt - Subscription options.
     * @param opt.before - Listen to the cancellable *before-open* event.
     * @param opt.oneOff - Auto-remove after first invocation. Defaults to `true` unless `before` is `true`.
     */
    static onOpen(el: HTMLElement | ArrayLike<HTMLElement>, handler: (e?: Event) => void, opt?: { before?: boolean, oneOff?: boolean }) {
        const instance = Dialog.getInstance(el);
        if (instance) {
            instance.onOpen(handler, opt);
            return;
        }

        const target = isArrayLike(el) ? el[0] : el;
        if (target) {
            const before = opt?.before ?? false;
            const events = [before ? "panelbeforeopen" : "panelopen", before ? "dialogbeforeopen" : "dialogopen", before ? "modalbeforeopen" : "modalopen"];
            const wrapper = (e: Event) => {
                if (isOfInnerDialog(e, target))
                    return;
                handler(e);
                if (opt?.oneOff ?? !before) {
                    events.forEach(type => Fluent.off(target, type, wrapper));
                }
            }
            // don't know which mode the dialog will be opened, so we need to listen to all events
            events.forEach(type => Fluent.on(target, type, wrapper));
        }
    }

    /**
     * Opens the dialog.
     * @remarks Dispatches the provider-specific show command (`openPanel`, `jQuery.dialog("open")`, or `bootstrap.Modal.show`).
     * @returns The dialog instance for chaining.
     */
    open() {
        const target = getDialogEventsNode(this.el);
        if (!target)
            return;
        // the one of the last time, unless it is still closing with it, as Bootstrap doesn't open it then
        if (!target.classList.contains("modal") || !isBSModalClosing(target)) {
            setDialogResult(this.el, null);
            this.dialogResult = null;
        }
        if (target.classList.contains("panel-body"))
            openPanel(this.el);
        else if (target.classList.contains("ui-dialog-content"))
            getjQuery()?.(target).dialog("open");
        else if (target.classList.contains("modal")) {
            if (isBS5Plus()) {
                bootstrap?.Modal?.getInstance?.(target)?.show?.();
            } else {
                let $ = getjQuery();
                if ($?.fn?.modal)
                    $(target).modal?.("show");
            }
        }

        return this;
    }

    /**
     * Gets the current title text of the dialog.
     * @returns The header title text, or `undefined` when the dialog has no header.
     */
    title(): string;
    /**
     * Sets the title text of the dialog.
     * @param value - New title text to display in the header.
     * @returns The dialog instance for chaining.
     */
    title(value: RenderableContent): this;
    title(value?: RenderableContent): string | this {
        let title = this.getHeaderNode()?.querySelector(".modal-title, .panel-titlebar-text, .ui-dialog-title");
        if (value === void 0 && !arguments.length)
            return title?.textContent;

        if (title) {
            // an element or a fragment is the content of the title, e.g. a text with a badge after it
            if (value instanceof Node)
                title.replaceChildren(value);
            else
                title.textContent = value;
        }
        return this;
    }

    /**
     * Sets a short subtitle under the title of the dialog, e.g. whose record it is. It is a `div.subtitle-text` in
     * the header, after its other contents, which the themes show on a line of its own under the title.
     * @param value - The subtitle, or null or an empty string to remove it.
     * @returns The dialog instance for chaining.
     */
    subtitle(value: RenderableContent): this {
        const header = this.getHeaderNode();
        if (!header)
            return this;

        let subtitle = header.querySelector<HTMLElement>(":scope > .subtitle-text");
        if (value == null || value === "") {
            subtitle?.remove();
            header.classList.remove("has-subtitle");
            return this;
        }

        subtitle ??= header.appendChild(<div class="subtitle-text" /> as HTMLElement);
        subtitle.replaceChildren(value);
        header.classList.add("has-subtitle");
        return this;
    }

    /**
     * Identifies the backing provider for this instance.
     * @returns `"bsmodal"`, `"uidialog"`, or `"panel"`, or `null` when the element is not attached or the dialog was disposed.
     */
    get type(): DialogProviderType {
        const root = getDialogNode(this.el);
        if (!root)
            return null;
        if (root.classList.contains("modal"))
            return "bsmodal";
        if (root.classList.contains("ui-dialog"))
            return "uidialog";
        if (root.classList.contains("s-Panel"))
            return "panel";
        return null;
    }

    /**
     * Gets the body / content node of the dialog (`.modal-body`, `.panel-body`, or `.ui-dialog-content`).
     * @returns The content element, or the raw `el` supplied at construction.
     */
    getContentNode(): HTMLElement {
        return this.el;
    }

    /**
     * Gets the root dialog element (`.modal`, `.ui-dialog`, or `.s-Panel`).
     * @returns The root element, or `null` when not found.
     */
    getDialogNode(): HTMLElement {
        return getDialogNode(this.el);
    }

    /**
     * Gets the node that receives open/close lifecycle events (`.modal`, `.panel-body`, or `.ui-dialog-content`).
     * @returns The events node, or a fallback lookup via the root element.
     */
    getEventsNode(): HTMLElement {
        return getDialogEventsNode(this.el);
    }

    /**
     * Gets the footer element (`.modal-footer`, `.panel-footer`, or `.ui-dialog-footer`), if present.
     * @returns The footer element or `null` when there is none.
     */
    getFooterNode(): HTMLElement {
        return this.getDialogNode()?.querySelector(".modal-footer, .panel-footer, .ui-dialog-footer");
    }

    /**
     * Gets the header element (`.modal-header`, `.panel-titlebar`, or `.ui-dialog-titlebar`), if present.
     * @returns The header element or `null` when there is none.
     */
    getHeaderNode(): HTMLElement {
        return this.getDialogNode()?.querySelector(".modal-header, .panel-titlebar, .ui-dialog-titlebar");
    }

    private onButtonClick(e: MouseEvent, btn: DialogButton) {
        // the buttons of a modal still work while it fades out, e.g. for a double click or a second Enter, and the first one
        // already did what it does
        const target = getDialogEventsNode(this.el);
        if (target && (closeOnceShown.has(target) || isBSModalClosing(target)))
            return;

        e ??= new Event("click") as MouseEvent;
        if (!btn.click) {
            if (btn.result)
                this.close(btn.result);
            return;
        }

        // the same while its result is waited for, but only shortly, as a promise may never end
        if (Date.now() - (this.pendingClicks?.get(btn)?.time ?? 0) < 500)
            return;

        const value = btn.click(e);
        if (isPromiseLike(value)) {
            const click = { time: Date.now() };
            (this.pendingClicks ??= new WeakMap()).set(btn, click);
            // a late answer doesn't end the wait for the click after it
            const answered = () => this.pendingClicks.get(btn) === click && this.pendingClicks.delete(btn);
            value.then(value => {
                answered();
                btn.result && value !== false && !Fluent.isDefaultPrevented(e) && this.close(btn.result);
            }, error => {
                answered();
                throw error;
            });
        }
        else if (btn.result && value !== false && !Fluent.isDefaultPrevented(e))
            this.close(btn.result);
    }

    private createBSButtons(footer: Element, buttons: DialogButton[]) {
        for (let btn of buttons) {
            Fluent(dialogButtonToBS(btn))
                .appendTo(footer)
                .on("click", e => this.onButtonClick(e, btn));
        }
    }

    private createBSModal(opt: DialogOptions): void {

        const titleId = "modal-title-" + (++modalCount);
        const header = <div class="modal-header"><h5 class="modal-title" id={titleId}></h5></div> as HTMLDivElement;

        let bs5 = isBS5Plus();
        if (opt.closeButton) {
            const closeButton = <button type="button" class={bs5 ? "btn-close" : "close"} aria-label={DialogTexts.CloseButton}>
                {!bs5 && <span aria-hidden="true">✕</span>}
            </button> as HTMLButtonElement;
            closeButton.dataset[bs5 ? "bsDismiss" : "dismiss"] = "modal";

            if (isBS3()) {
                header.prepend(closeButton);
            } else {
                header.appendChild(closeButton);
            }
        }

        this.el.classList.add("modal-body");

        const footer = <div class="modal-footer"></div> as HTMLDivElement;
        if (opt.buttons) {
            this.createBSButtons(footer, opt.buttons);
        }

        const modal = document.body.appendChild(
            <div class={["modal", opt.dialogClass, opt.fade && "fade"]} tabindex={-1} aria-labelledby={titleId}>
                <div class={[
                    "modal-dialog",
                    opt.size && "modal-" + opt.size,
                    opt.fullScreen && "modal-fullscreen" + (typeof opt.fullScreen === "string" ? `-${opt.fullScreen}` : ""),
                    opt.centered && "modal-dialog-centered",
                    opt.scrollable && "modal-dialog-scrollable",
                    opt.height && opt.height !== "auto" && "s-modal-height",
                    opt.height && opt.height !== "auto" && "s-modal-height-" + opt.height]}>
                    <div class="modal-content">
                        {header}
                        {this.el}
                        {footer}
                    </div>
                </div>
            </div>
        );

        let modalOpt = {
            backdrop: opt.backdrop,
            keyboard: opt.closeOnEscape
        };

        if (opt.providerOptions)
            Object.assign(modalOpt, opt.providerOptions("bsmodal", opt));

        if (bs5 && bootstrap.Modal) {
            // the modal would close also when an open calendar uses the key, so it is closed by the handler the panels have
            closeDialogOnEscape(modal as HTMLElement, modalOpt.keyboard ?? false, () => hideBSModal(modal as HTMLElement));
            modal.addEventListener("hidePrevented.bs.modal", e => modalOpt.keyboard && isEscapePressed() && e.preventDefault());
            const modalObj = new bootstrap.Modal(modal, { ...modalOpt, keyboard: false });
            if (modalObj && modalObj._focustrap && modalObj._focustrap._handleFocusin) {
                const org: Function = modalObj._focustrap._handleFocusin;
                modalObj._focustrap._handleFocusin = function (event: Event) {
                    if (event.target &&
                        (event.target as any).closest('.dropdown-menu, .s-dropdown-menu, .ui-datepicker, .select2-drop, .cke, .cke_dialog, .flatpickr-calendar'))
                        return;
                    org.apply(this, arguments);
                }
            }
        }
        else {
            getjQuery()?.(modal)?.modal?.(modalOpt);
        };
    }

    private createPanel(opt: DialogOptions) {

        // it takes the focus when an empty part of it is clicked, as a modal does, so that its hotkeys go on working
        const panel = <div hidden class={["s-Panel", opt.dialogClass]} tabindex={-1}>
            <div class="panel-titlebar">
                <div class="panel-titlebar-text"></div>
                {opt.closeButton && <button type="button" class="panel-titlebar-close" onClick={this.close.bind(this, null)}></button>}
            </div>
        </div> as HTMLDivElement;

        this.el.classList.add("panel-body");

        if (this.el.parentElement &&
            this.el.parentElement !== document.body) {
            this.el.parentElement.insertBefore(panel, this.el);
        }

        panel.appendChild(this.el);
        closeDialogOnEscape(panel, opt.closeOnEscape, () => this.close(null));

        if (opt.buttons) {
            this.createBSButtons(panel.appendChild(<div class="panel-footer"></div>) as Element, opt.buttons);
        }
    }

    private createUIDialog(opt: DialogOptions): void {

        let uiOpt: any = {
            autoOpen: opt.autoOpen,
            dialogClass: opt.dialogClass,
            title: opt.title instanceof Node ? opt.title.textContent : opt.title,
            modal: opt.modal,
            width: opt.width,
            resizable: false
        } as any;

        if (opt.centered)
            uiOpt.position = { my: 'center', at: 'center', of: window };

        if (opt.buttons) {
            uiOpt.buttons = opt.buttons.map(btn => {
                let uiButton = dialogButtonToUI(btn);
                uiButton.click = (e: MouseEvent) => this.onButtonClick(e, btn);
                return uiButton;
            });
        }

        if (opt.providerOptions)
            uiOpt = Object.assign(uiOpt, opt.providerOptions("uidialog", omitUndefined(opt)));

        const $ = getjQuery();
        // jQuery UI focuses the first button itself, which may not be the default one
        if (opt.buttons?.some(x => x.default))
            $?.(this.el).on("dialogopen", () => focusDefaultButton(this.el.closest<HTMLElement>(".ui-dialog")));
        $?.(this.el).dialog(uiOpt);
    }


    /**
     * Disposes the dialog, removing it from the DOM and unbinding event handlers.
     * @remarks
     * Handles all three providers: destroys a jQuery UI dialog, disposes a Bootstrap modal instance, or removes the panel markup. Falls back to plain DOM removal when no library is present. Safe to call multiple times.
     */
    dispose(): void {
        try {
            let target = getDialogEventsNode(this.el) ?? this.el;
            if (!target)
                return;

            try {
                if (target.classList.contains("ui-dialog-content")) {
                    getjQuery?.()(target)?.dialog?.('destroy');
                    target.classList.remove("ui-dialog-content");
                    target = target.closest(".ui-dialog") ?? target;
                }
                else if (target.classList.contains("modal")) {
                    const modal = getBSModal(target);
                    if (modal?.dispose) {
                        disposeBSModal(target, modal);
                    }
                    else if (!getjQuery() && isBS5Plus()) {
                        // it has no instance, or is disposed already
                    }
                    else {
                        getjQuery()?.(target)?.modal?.(isBS3() ? "destroy" : "dispose");
                    }
                    this.el?.classList.remove("modal-body");
                }
                else {
                    this.el?.classList.remove("panel-body");
                    target = target.closest(".s-Panel") ?? target;
                }
            }
            finally {
                Fluent.remove(target);
            }
        }
        finally {
            this.el = null;
        }
    }
}

/**
 * Determines whether a Bootstrap modal provider is available.
 * @returns `true` when Bootstrap 5+ `bootstrap.Modal` or jQuery `fn.modal` (Bootstrap 3/4) is loaded.
 */
export function hasBSModal() {
    return isBS5Plus() || !!(getjQuery()?.fn?.modal);
}

/**
 * Determines whether the jQuery UI dialog provider is available.
 * @returns `true` when `jQuery.ui.dialog` is loaded.
 */
export function hasUIDialog() {
    return !!(getjQuery()?.ui?.dialog);
}

/**
 * Resolves the jQuery UI / Bootstrap button name collision.
 * @remarks
 * When both `$.fn.button` (Bootstrap) and `$.ui.button` (jQuery UI) are present, this moves Bootstrap's implementation to `$.fn.btn` via `noConflict()` so jQuery UI dialogs keep their button widget. Invoked automatically on module load.
 */
export function uiAndBSButtonNoConflict() {
    const $ = getjQuery();

    // if both jQuery UI and bootstrap button exists, prefer jQuery UI button as UI dialog needs them
    if ($ && $.fn?.button?.noConflict && $.ui?.button) {
        $.fn.btn = $.fn.button.noConflict();
    }
}

uiAndBSButtonNoConflict();

function dialogButtonToBS(x: DialogButton): HTMLButtonElement {
    let html = htmlEncode(x.text);
    let iconClass = iconClassName(x.icon);
    if (iconClass)
        html = '<i class="' + htmlEncode(iconClass) + '"></i>' + (html ? (" " + html) : "");
    let button = document.createElement("button");
    button.type = "button";
    button.classList.add("btn");
    Fluent.addClass(button, x.cssClass ?? "btn-secondary");
    if (x.hint)
        button.setAttribute("title", x.hint);
    button.innerHTML = html;
    if (x.default)
        button.dataset.dialogDefault = "true";
    return button;
}

function dialogButtonToUI(x: DialogButton): any {
    let html = htmlEncode(x.text);
    let iconClass = iconClassName(x.icon);
    if (iconClass)
        html = '<i class="' + htmlEncode(iconClass) + '"></i>' + (html ? (" " + html) : "");
    let button = {
        text: html,
        click: x.click
    } as any;
    if (x.cssClass)
        button.cssClass = x.cssClass;
    if (x.default)
        button["data-dialog-default"] = "true";
    return button;
}


/**
 * Creates an "OK" dialog button.
 * @param opt - Optional overrides for {@link DialogButton} properties. Only `text`, `cssClass`, `result`, and `click` are respected; unspecified fields fall back to localized defaults.
 * @returns A {@link DialogButton} with `text` defaulting to `DialogTexts.OkButton`, `cssClass` to `"btn-info"`, and `result` to `"ok"`.
 * @example
 * ```ts
 * new Dialog({ buttons: [okDialogButton({ click: () => save() })] });
 * ```
 */
export function okDialogButton(opt?: DialogButton): DialogButton {
    return {
        text: opt?.text != void 0 ? opt.text : DialogTexts.OkButton,
        cssClass: opt?.cssClass != void 0 ? opt.cssClass : 'btn-info',
        result: opt?.result != void 0 ? opt.result : 'ok',
        click: opt?.click,
        default: opt?.default
    }
}

/**
 * Creates a dialog button which, by default, has "Yes" as the caption (localized) and "yes" as the result.
 * @param opt - Optional configuration for the dialog button.
 * @returns The dialog button with the specified configuration.
 */
export function yesDialogButton(opt?: DialogButton): DialogButton {
    return {
        text: opt?.text != void 0 ? opt.text : DialogTexts.YesButton,
        cssClass: opt?.cssClass != void 0 ? opt.cssClass : 'btn-primary',
        result: opt?.result != void 0 ? opt.result : 'yes',
        click: opt?.click,
        default: opt?.default
    }
}

/**
 * Creates a dialog button which, by default, has "No" as the caption (localized) and "no" as the result.
 * @param opt - Optional configuration for the dialog button.
 * @returns The dialog button with the specified configuration.
 */
export function noDialogButton(opt?: DialogButton): DialogButton {
    return {
        text: opt?.text != void 0 ? opt.text : DialogTexts.NoButton,
        cssClass: opt?.cssClass != void 0 ? opt.cssClass : isBS5Plus() ? 'btn-danger' : 'btn-default',
        result: opt?.result != void 0 ? opt.result : 'no',
        click: opt?.click,
        default: opt?.default
    }
}

/**
 * Creates a dialog button which, by default, has "Cancel" as the caption (localized) and "cancel" as the result.
 * @param opt - Optional configuration for the dialog button.
 * @returns The dialog button with the specified configuration.
 */
export function cancelDialogButton(opt?: DialogButton): DialogButton {
    return {
        text: opt?.text != void 0 ? opt.text : DialogTexts.CancelButton,
        cssClass: opt?.cssClass != void 0 ? opt.cssClass : isBS5Plus() ? 'btn-secondary' : 'btn-default',
        result: opt?.result != void 0 ? opt.result : 'cancel',
        click: opt?.click,
        default: opt?.default
    }
}


/**
 * Localizable text constants for dialogs.
 * @remarks
 * Each property is a getter that calls `localText("Dialogs." + key, defaultValue)` and HTML-encodes the result. Defaults are in English; override via `Texts.Dialogs.*` localizations.
 */
export namespace DialogTexts {
    /**
     * Title for alert dialogs.
     */
    export declare const AlertTitle: string;

    /**
     * Text for the cancel button in dialogs.
     */
    export declare const CancelButton: string;

    /**
     * Text for the close button in dialogs.
     */
    export declare const CloseButton: string;

    /**
     * Title for confirmation dialogs.
     */
    export declare const ConfirmationTitle: string;

    /**
     * Title for information dialogs.
     */
    export declare const InformationTitle: string;

    /**
     * Hint for maximizing dialogs.
     */
    export declare const MaximizeHint: string;

    /**
     * Text for the "No" button in dialogs.
     */
    export declare const NoButton: string;

    /**
     * Text for the "OK" button in dialogs.
     */
    export declare const OkButton: string;

    /**
     * Title for the prompt dialog.
     */
    export declare const PromptTitle: string;

    /**
     * Hint for restoring dialogs.
     */
    export declare const RestoreHint: string;

    /**
     * Title for success dialogs.
     */
    export declare const SuccessTitle: string;

    /**
     * Title for warning dialogs.
     */
    export declare const WarningTitle: string;

    /**
     * Text for the "Yes" button in dialogs.
     */
    export declare const YesButton: string;

    const defaultTxt: Record<string, string> = {
        AlertTitle: 'Alert',
        CancelButton: 'Cancel',
        CloseButton: 'Close',
        ConfirmationTitle: 'Confirm',
        InformationTitle: 'Information',
        MaximizeHint: 'Maximize',
        NoButton: 'No',
        OkButton: 'OK',
        PromptTitle: 'Prompt',
        RestoreHint: 'Restore',
        SuccessTitle: 'Success',
        WarningTitle: 'Warning',
        YesButton: 'Yes'
    };

    function get(this: string) {
        return localText("Dialogs." + this, defaultTxt[this]);
    }

    for (let k of Object.keys(defaultTxt)) {
        Object.defineProperty(DialogTexts, k, {
            get: get.bind(k)
        });
    }
}

function setDialogResult(el: HTMLElement, result: string | null) {
    if (!el)
        return;
    if (result == null)
        delete el.dataset.dialogResult;
    else
        el.dataset.dialogResult = result;
}

/** Whether an event came up from a dialog that is inside the one of the target, e.g. a panel in a panel. */
function isOfInnerDialog(e: Event, target: HTMLElement): boolean {
    const source = e?.target as HTMLElement;
    return !!source && source !== target && typeof source.closest === "function" && target.contains(source) &&
        !!getDialogNode(target) && getDialogNode(source) !== getDialogNode(target);
}

/** Listens to an event of a dialog, but not to the ones of the dialogs inside it. */
function listenToOwn(target: HTMLElement, type: string, oneOff: boolean, handler: (e?: Event) => void) {
    const listener = function (this: any, e: Event) {
        if (isOfInnerDialog(e, target))
            return;
        if (oneOff)
            Fluent.off(target, type, listener);
        handler.call(this, e);
    };
    Fluent.on(target, type, listener);
}

/** Gets the Bootstrap 5+ modal of an element, or undefined. */
function getBSModal(target: HTMLElement): any {
    return isBS5Plus() ? bootstrap.Modal.getInstance?.(target) ?? undefined : undefined;
}

function isBSModalClosing(target: HTMLElement): boolean {
    const modal = getBSModal(target);
    return !!modal && modal._isShown === false && modal._isTransitioning === true;
}

// the modals to close once they are shown, see hideBSModal
const closeOnceShown = new WeakSet<Element>();

/**
 * Hides a Bootstrap 5+ modal. Bootstrap ignores it while the modal fades in, so then it is hidden right after.
 * @param target - The modal element.
 * @param refused - Called when the modal stays open, as a handler prevented it.
 */
function hideBSModal(target: HTMLElement, refused?: () => void) {
    const modal = getBSModal(target);
    if (!modal)
        return;

    if (modal._isShown && modal._isTransitioning) {
        if (!closeOnceShown.has(target)) {
            closeOnceShown.add(target);
            target.addEventListener("shown.bs.modal", () => {
                closeOnceShown.delete(target);
                hideBSModal(target, refused);
            }, { once: true });
        }
        return;
    }

    modal.hide?.();
    modal._isShown && refused?.();
}

/** Disposes a Bootstrap 5+ modal. Bootstrap leaves the page unable to scroll when it is still open. */
function disposeBSModal(target: HTMLElement, modal: any) {
    const animated = modal._isTransitioning;
    const wasOpen = modal._isShown || animated;
    const scrollBar = modal._scrollBar;
    modal.dispose();
    // an animation that still runs calls these when it ends, where Bootstrap would use the element that is gone
    if (animated)
        Object.assign(modal, { _config: {}, _showElement: () => { }, _hideModal: () => { } });
    if (wasOpen) {
        // back to what it was before this one opened, which is also not to scroll if there is another one below it
        scrollBar?.reset?.();
        if (!Array.from(document.querySelectorAll(".modal.show")).some(x => x !== target))
            document.body.classList.remove("modal-open");
    }
}

function closePanel(el: (HTMLElement | ArrayLike<HTMLElement>)) {

    let panel = getDialogNode(el);
    if (!panel || panel.hidden)
        return;

    const eventsNode = getDialogEventsNode(el) ?? panel;

    let event = Fluent.trigger(eventsNode, "panelbeforeclose");
    if (Fluent.isDefaultPrevented(event))
        return;
    panel.hidden = true;

    let uniqueName = panel.dataset.paneluniquename;
    if (uniqueName) {
        document.querySelectorAll(`[data-hiddenby="${uniqueName}"]`).forEach(hiddenBy => {
            hiddenBy.removeAttribute("data-hiddenby");
        });
    }

    // the modal under the panel stops the page from scrolling again, see openPanel
    const modalOpen = panel.dataset.panelmodalopen;
    if (modalOpen != null) {
        delete panel.dataset.panelmodalopen;
        if (document.querySelector(".modal.show:not([data-hiddenby]), .modal.in:not([data-hiddenby])")) {
            if (modalOpen.charAt(0) === "1")
                document.body.classList.add("modal-open");
            document.body.style.cssText = modalOpen.substring(1);
        }
    }

    Fluent.trigger(window, "resize");
    document.querySelectorAll(".require-layout").forEach((rl: HTMLElement) => Fluent.isVisibleLike(rl) && Fluent.trigger(rl, "layout"));

    // back to where the page was, e.g. the row of a list that opened the panel
    const scrollTop = panel.dataset.panelscrolltop;
    if (scrollTop != null) {
        delete panel.dataset.panelscrolltop;
        const scroller = document.scrollingElement as HTMLElement;
        if (scroller)
            scroller.scrollTop = parseFloat(scrollTop) || 0;
    }

    Fluent.trigger(eventsNode, "panelclose");
}

function openPanel(element: HTMLElement | ArrayLike<HTMLElement>, uniqueName?: string) {

    let panel = getDialogNode(element);
    if (!panel)
        return;

    let container = panel.parentElement && panel.parentElement !== document.body ? panel.parentElement :
        (document.querySelector('.panels-container') ?? document.querySelector('section.content') as HTMLElement ?? panel.parentElement ?? document.body);

    if (panel.parentElement !== container) {
        container.appendChild(panel);
    }

    let eventNode = getDialogEventsNode(element) ?? panel;

    let event = Fluent.trigger(eventNode, "panelbeforeopen");
    if (Fluent.isDefaultPrevented(event))
        return;

    // the page may be scrolled, e.g. down a list on a phone, where the dialogs open as panels, and the panel takes the
    // place of the content, so the page would show the panel scrolled by as much; read before the content is hidden,
    // which makes the page shorter
    const scroller = document.scrollingElement as HTMLElement;
    const scrollTop = scroller?.scrollTop ?? 0;

    panel.dataset.paneluniquename = uniqueName || panel.id || new Date().getTime().toString();
    function setHideBy(e: HTMLElement) {
        if (e === panel ||
            e.tagName === "LINK" ||
            e.tagName === "SCRIPT" ||
            e.hidden ||
            e.dataset.hiddenby ||
            (container && e.parentElement !== container) && !Fluent.isVisibleLike(e))
            return;

        e.dataset.hiddenby = panel.dataset.paneluniquename;
    }

    // a modal stops the page from scrolling, which the panel needs, until the panel closes, see closePanel; read before
    // the modals are hidden, as Bootstrap may have removed "modal-open" while a modal is still open, e.g. on closing
    // another modal over it
    const body = document.body;
    if (body && panel.dataset.panelmodalopen == null && (body.classList.contains("modal-open") ||
        document.querySelector(".modal.show:not([data-hiddenby]), .modal.in:not([data-hiddenby])"))) {
        panel.dataset.panelmodalopen = (body.classList.contains("modal-open") ? "1" : "0") + body.style.cssText;
        body.classList.remove("modal-open");
        body.style.overflow = "";
        body.style.paddingRight = "";
    }

    if (container) {
        let c = container.children;
        const cl = c.length;
        for (let i = 0; i < cl; i++) {
            setHideBy(c[i] as HTMLElement);
        }
    }

    // the backdrop of a Bootstrap modal is a sibling of it under the body, so it would stay over the panel
    document.querySelectorAll('.ui-dialog, .ui-widget-overlay, .modal.show, .modal.in, .modal-backdrop').forEach(setHideBy);

    panel.hidden = false;
    delete panel.dataset.hiddenby;

    if (scroller && scrollTop > 0) {
        // the position of the list to return to when the panel closes; the router may add a history entry for the
        // panel, which closing it goes back from, and the browser would then restore the position of the page as it
        // was when the entry was added, i.e. with its content hidden, so the page, which is the current entry until
        // then, leaves its position to this code (scrollRestoration is a setting of the current history entry)
        panel.dataset.panelscrolltop = "" + scrollTop;
        if ("scrollRestoration" in getWindowHistory())
            getWindowHistory().scrollRestoration = "manual";
        const top = panel.getBoundingClientRect().top;
        if (top < 0) {
            const panelTop = scroller.scrollTop + top;
            // the top of the page, unless the panel starts below the first screen of the page
            scroller.scrollTop = panelTop < window.innerHeight ? 0 : panelTop;
        }
    }
    else
        delete panel.dataset.panelscrolltop;

    Fluent.trigger(eventNode, "panelopen");
}

/** Returns .s-Panel, .modal, .ui-dialog */
function getDialogNode(element: HTMLElement | ArrayLike<HTMLElement>): HTMLElement {
    if (isArrayLike(element))
        element = element[0];
    if (!element)
        return null;
    return element.closest(".modal, .s-Panel, .ui-dialog");

}

/** Returns .panel-body, .modal, .ui-dialog-content */
function getDialogEventsNode(element: HTMLElement | ArrayLike<HTMLElement>): HTMLElement {
    if (isArrayLike(element))
        element = element[0];
    if (!element)
        return null;
    return element.closest(".modal, .panel-body, .ui-dialog-content") as HTMLElement ??
        getDialogNode(element)?.querySelector(".panel-body, .ui-dialog-content");
}

/** Returns .panel-body, .modal, .ui-dialog-content */
function getDialogContentNode(element: HTMLElement | ArrayLike<HTMLElement>): HTMLElement {
    if (isArrayLike(element))
        element = element[0];
    if (!element)
        return null;
    return element.closest<HTMLElement>(".modal-body, .panel-body, .ui-dialog-content") ??
        getDialogNode(element)?.querySelector(".modal-body, .panel-body, .ui-dialog-content");
}

/**
 * Options for helper message dialogs (`alertDialog`, `confirmDialog`, etc.).
 * @remarks Extends {@link DialogOptions} with message-specific rendering flags.
 */
export interface MessageDialogOptions extends DialogOptions {
    /**
     * Whether to HTML-encode string messages. @defaultValue `true`
     * @deprecated Prefer passing a `RenderableContent` node or pre-sanitized HTML. When `false`, the string is sanitized via `sanitizeHtml`.
     */
    htmlEncode?: boolean;
    /**
     * Whether to preserve line breaks via `white-space: pre-wrap` on the message container. @defaultValue `true`
     * @remarks Only applied when the message is a string; element messages manage their own styling.
     */
    preWrap?: boolean;
}

function getMessageBodyHtml(message: RenderableContent, options?: MessageDialogOptions): HTMLElement {
    const div = document.createElement("div");
    div.className = "message";
    let preWrap = options == null || (options.preWrap == null && typeof message === "string") || options.preWrap;
    if (preWrap)
        div.style.whiteSpace = "pre-wrap";

    if (typeof message === "string" && message.length) {
        let encode = options == null || (options as any).htmlEncode == null || (options as any).htmlEncode;
        if (encode)
            div.innerText = message;
        else {
            div.innerHTML = sanitizeHtml(message);
        }
    }
    else {
        div.append(message ?? "");
    }

    return div;
}

/** What had the focus when a message dialog was opened, by the root element of the message. */
const messageOpeners = new WeakMap<Element, HTMLElement>();

/**
 * Creates a message dialog, which gives the focus back when it is closed, so that the next key, e.g. a hotkey of the dialog
 * below, is for what was used before the message. jQuery UI does it itself.
 * @param create - Creates the dialog.
 */
function withFocusReturn(create: () => Dialog): Dialog {
    let opener = document.activeElement as HTMLElement;
    // a message that another one opens while it closes is for what that one was opened from
    const previous = messageOpeners.get(opener?.closest?.(".modal"));
    if (previous)
        opener = previous;

    // nothing has it, e.g. after an item of a menu is clicked, which is hidden by now, so it is for the dialog below
    if (!opener || opener === document.body)
        opener = topDialog();

    const dialog = create();
    const root = dialog.getDialogNode?.();
    if (!root?.classList.contains("modal") || !opener)
        return dialog;

    messageOpeners.set(root, opener);
    const openerDialog = opener.closest<HTMLElement>(".modal, .s-Panel, .ui-dialog");
    dialog.onClose(() => {
        const free = () => !document.activeElement || document.activeElement === document.body || root.contains(document.activeElement);
        // something else took the focus, or another dialog is open over the element
        const top = Array.from(document.querySelectorAll<HTMLElement>(".modal.show")).filter(x => x !== root && !x.dataset.hiddenby)
            .sort((a, b) => (parseInt(a.style.zIndex, 10) || 0) - (parseInt(b.style.zIndex, 10) || 0)).pop();
        if (!free() || (top && !top.contains(opener)))
            return;
        // the element may be gone, hidden or disabled by now, e.g. an item of a menu, and then it is for its dialog
        for (const el of [opener, openerDialog]) {
            if (el?.isConnected && free())
                el.focus?.({ preventScroll: true });
        }
    });
    return dialog;
}

function createMessageDialog(opt: {
    cssClass: string,
    title: string,
    getButtons: () => DialogButton[],
    native: (msg: string) => string,
    message: RenderableContent,
    options: MessageDialogOptions
}): Partial<Dialog> {

    if (!hasBSModal() && !hasUIDialog()) {
        const msg: string = opt.message == null ? "" : typeof opt.message === "string" ? opt.message : opt.message.textContent;
        const result = opt.native(msg);
        opt.options?.onClose?.(result);
        return {
            result
        }
    }

    let options: MessageDialogOptions = Object.assign({}, Dialog.messageDefaults, {
        dialogClass: "s-MessageDialog" + (opt.cssClass ? " " + opt.cssClass : ""),
        title: opt.title
    } satisfies MessageDialogOptions, opt.options);

    if (options.buttons == void 0) {
        options.buttons = opt.getButtons();
    }

    // Enter presses the first button of a message, unless its buttons tell which one, or that none does
    if (options.buttons.length && !options.buttons.some(x => x.default != null))
        options.buttons[0] = { ...options.buttons[0], default: true };

    if (options.providerOptions === void 0) {
        options.providerOptions = (type) => {
            if (type === "uidialog") {
                return {
                    width: '40%',
                    maxWidth: 450,
                    minWidth: 180,
                    resizable: false
                }
            }
        }
    }

    if (options.element === void 0) {
        options.element = el => el.append(getMessageBodyHtml(opt.message, options));
    }

    return withFocusReturn(() => new Dialog(options));
}

/**
 * Displays a modal alert dialog with a single OK button.
 * @param message - Text or renderable content shown in the dialog body.
 * @param options - Additional {@link MessageDialogOptions}.
 * @returns A {@link Dialog} handle (partial when falling back to the native `alert()`), whose `result` is `"ok"`.
 * @remarks Falls back to the native `alert()` when neither Bootstrap modal nor jQuery UI dialog is available.
 * @example
 * ```ts
 * alertDialog("An error occurred!");
 * ```
 */
export function alertDialog(message: RenderableContent, options?: MessageDialogOptions): Partial<Dialog> {
    return createMessageDialog({
        message,
        options,
        cssClass: "s-AlertDialog",
        title: DialogTexts.AlertTitle,
        getButtons: () => [okDialogButton({ cssClass: 'btn-danger' })],
        native: (msg) => {
            alert(msg);
            return "ok";
        }
    });
}

/**
 * Additional options for {@link confirmDialog}.
 * @remarks Extends {@link MessageDialogOptions} with callbacks for the secondary buttons.
 */
export interface ConfirmDialogOptions extends MessageDialogOptions {
    /** When `true`, an extra Cancel button (`result` `"cancel"`) is rendered alongside Yes/No. */
    cancelButton?: boolean;
    /** Callback invoked when the Cancel button is clicked (only when `cancelButton` is `true`). */
    onCancel?: () => void;
    /** Callback invoked when the No button is clicked. */
    onNo?: () => void;
    /**
     * The button that has the focus when the dialog opens, so that Enter or Space presses it: `"yes"` by default.
     * Pass `"no"`, or `"cancel"` with `cancelButton`, for a confirmation of something that can't be undone, e.g. a
     * delete, so that a key pressed by habit does not do it.
     */
    defaultButton?: "yes" | "no" | "cancel";
}

/**
 * Displays a confirmation dialog with Yes / No (and optional Cancel) buttons.
 * @param message - Text or renderable content shown in the dialog body.
 * @param onYes - Callback invoked when the Yes button is clicked.
 * @param options - Additional {@link ConfirmDialogOptions}.
 * @returns A {@link Dialog} handle (partial when falling back to the native `confirm()`), whose `result` is `"yes"`, `"no"`, or `"cancel"`.
 * @remarks Falls back to the native `confirm()` when neither Bootstrap modal nor jQuery UI dialog is available.
 * @example
 * ```ts
 * confirmDialog("Are you sure you want to delete?", () => {
 *   // do something when yes is clicked
 * });
 * ```
 */
export function confirmDialog(message: RenderableContent, onYes: () => void, options?: ConfirmDialogOptions): Partial<Dialog> {
    return createMessageDialog({
        message,
        options,
        cssClass: "s-ConfirmDialog",
        title: DialogTexts.ConfirmationTitle,
        getButtons: () => {
            const def = options?.defaultButton === "cancel" && !options.cancelButton ? "no" : (options?.defaultButton ?? "yes");
            let buttons = [yesDialogButton({ click: onYes, default: def === "yes" }),
                noDialogButton({ click: options?.onNo, default: def === "no" })];
            if (options?.cancelButton)
                buttons.push(cancelDialogButton({ click: options?.onCancel, default: def === "cancel" }));
            return buttons;
        },
        native: (msg) => {
            const result = window.confirm(msg);
            if (result) {
                onYes?.();
                return 'yes';
            }
            else {
                options?.onNo?.();
                return result === false ? "no" : "";
            }
        }
    });
}

/**
 * Displays an informational dialog with a single OK button.
 * @param message - Text or renderable content shown in the dialog body.
 * @param onOk - Optional callback invoked when OK is clicked.
 * @param options - Additional {@link MessageDialogOptions}.
 * @returns A {@link Dialog} handle (partial when falling back to the native `alert()`).
 * @example
 * ```ts
 * informationDialog("Operation complete", () => {
 *   // do something when OK is clicked
 * });
 * ```
 */
export function informationDialog(message: RenderableContent, onOk?: () => void, options?: MessageDialogOptions): Partial<Dialog> {
    return createMessageDialog({
        message,
        options,
        cssClass: "s-InformationDialog",
        title: DialogTexts.InformationTitle,
        getButtons: () => [okDialogButton({ click: onOk, cssClass: 'btn-info' })],
        native: (msg) => {
            alert(msg);
            onOk?.();
            return "ok";
        }
    });
}

/**
 * Displays a success dialog with a single OK button.
 * @param message - Text or renderable content shown in the dialog body.
 * @param onOk - Optional callback invoked when OK is clicked.
 * @param options - Additional {@link MessageDialogOptions}.
 * @returns A {@link Dialog} handle (partial when falling back to the native `alert()`).
 * @example
 * ```ts
 * successDialog("Operation complete", () => {
 *   // do something when OK is clicked
 * });
 * ```
 */
export function successDialog(message: RenderableContent, onOk?: () => void, options?: MessageDialogOptions): Partial<Dialog> {
    return createMessageDialog({
        message,
        options,
        cssClass: "s-SuccessDialog",
        title: DialogTexts.SuccessTitle,
        getButtons: () => [okDialogButton({ click: onOk, cssClass: 'btn-success' })],
        native: (msg) => {
            alert(msg);
            onOk?.();
            return "ok";
        }
    });
}

/**
 * Displays a warning dialog with a single OK button.
 * @param message - Text or renderable content shown in the dialog body.
 * @param options - Additional {@link MessageDialogOptions}.
 * @returns A {@link Dialog} handle (partial when falling back to the native `alert()`).
 * @example
 * ```ts
 * warningDialog("Something is odd!");
 * ```
 */
export function warningDialog(message: RenderableContent, options?: MessageDialogOptions): Partial<Dialog> {
    return createMessageDialog({
        message,
        options,
        cssClass: "s-WarningDialog",
        title: DialogTexts.WarningTitle,
        getButtons: () => [okDialogButton({ cssClass: 'btn-warning' })],
        native: (msg) => {
            alert(msg);
            return "ok";
        }
    });
}

/**
 * Options for {@link iframeDialog}.
 */
export interface IFrameDialogOptions {
    /** HTML string rendered inside the sandboxed `iframe` via `srcdoc`. Sanitized before injection. */
    html?: string;
}

/**
 * Displays a dialog whose content is an `iframe` rendering arbitrary HTML.
 * @param options - Configuration containing the HTML to display.
 * @param options.html - Raw HTML placed in the `iframe` `srcdoc` attribute after sanitization; wrapped in `<html>/<body>` when those tags are absent.
 * @returns A {@link Dialog} handle (partial when falling back to `alert` without modal support).
 * @remarks Falls back to `window.alert` with sanitized HTML when neither Bootstrap modal nor jQuery UI dialog is available.
 */
export function iframeDialog(options: IFrameDialogOptions): Partial<Dialog> {

    if (!hasBSModal() && !hasUIDialog()) {
        window.alert(sanitizeHtml(options.html));
        return {
            result: "ok"
        }
    }

    function onOpen(div: HTMLElement) {
        if (div) {
            let iframe = div.appendChild(document.createElement('iframe'));
            iframe.style.border = "none";
            iframe.style.width = "100%";
            let content = sanitizeHtml(options.html);
            if (content.indexOf('<body') < 0)
                content = "<body>" + content + "</body>";
            if (content.indexOf('<html') < 0)
                content = "<html>" + content + "</html>";
            iframe.srcdoc = content;
        }
    }

    return withFocusReturn(() => new Dialog({
        title: DialogTexts.AlertTitle,
        dialogClass: "s-IFrameDialog",
        size: "lg",
        autoOpen: true,
        element: el => {
            let div = document.createElement("div");
            div.style.overflow = "hidden";
            div.style.minHeight = "50vh";
            div.style.display = "flex";
            el.append(div);
            onOpen(div);
        },
        providerOptions: (type) => {
            if (type == "uidialog") {
                return {
                    width: '60%',
                    height: '400'
                }
            }
        }
    }));
}

const modalShow = (e: Event) => {
    const body = Dialog.getInstance(e.target as HTMLElement)?.getContentNode();
    if (body) {
        // the one of the last time
        setDialogResult(body, null);
        const evt = Fluent.trigger(body, "modalbeforeopen");
        if (Fluent.isDefaultPrevented(evt))
            e.preventDefault();
    }

    // Bootstrap adds the backdrop right after this event
    if (!e.defaultPrevented && typeof queueMicrotask === "function")
        queueMicrotask(() => stackModal(e.target as HTMLElement));
}

/**
 * Raises a modal that opens over other modals, and its backdrop if it has one, above them: Bootstrap gives all the
 * modals one z-index and all the backdrops another, so the backdrop of the second would be under the first modal.
 */
function stackModal(modal: HTMLElement) {
    if (!modal?.classList?.contains("modal") || typeof document === "undefined")
        return;

    const others = Array.from(document.querySelectorAll<HTMLElement>(".modal.show")).filter(x => x !== modal);
    if (!others.length)
        return;

    const top = Math.max(...others.map(x => parseInt(getComputedStyle(x).zIndex, 10) || 1055));
    modal.style.zIndex = String(top + 10);
    const backdrop = (globalThis as any).bootstrap?.Modal?.getInstance?.(modal)?._backdrop?._element as HTMLElement;
    if (backdrop?.style)
        backdrop.style.zIndex = String(top + 5);
}

/**
 * Gives the focus to the default button of a dialog that was opened, see `DialogButton.default`, unless something
 * in the dialog that is typed in has it, e.g. an input the dialog focused itself.
 */
function focusDefaultButton(dialog: HTMLElement): void {
    const button = dialog?.querySelector<HTMLElement>(
        ".modal-footer [data-dialog-default], .ui-dialog-buttonpane [data-dialog-default]");
    if (!button || (button as HTMLButtonElement).disabled)
        return;
    const active = document.activeElement as HTMLElement;
    if (active && active !== dialog && dialog.contains(active) &&
        (active.matches("input, select, textarea") || active.isContentEditable))
        return;
    try {
        button.focus();
    } catch { }
}

const modalShown = (e: Event) => {
    const body = Dialog.getInstance(e.target as HTMLElement)?.getContentNode();
    if (body) {
        Fluent.trigger(body, "modalopen");
    }
    focusDefaultButton(e.target as HTMLElement);
}

const modalHide = (e: Event) => {
    const body = Dialog.getInstance(e.target as HTMLElement)?.getContentNode();
    if (body) {
        const evt = Fluent.trigger(body, "modalbeforeclose");
        if (Fluent.isDefaultPrevented(evt))
            e.preventDefault();
    }
}

const modalHidden = (e: Event) => {
    const instance = Dialog.getInstance(e.target as HTMLElement);
    try {
        if (document.activeElement && instance && instance.getDialogNode()?.contains(document.activeElement))
            (document.activeElement as HTMLElement).blur?.();
    } catch { }
    const body = Dialog.getInstance(e.target as HTMLElement)?.getContentNode();
    if (body) {
        Fluent.trigger(body, "modalclose");
    }
}

function installBsModalEventPropagation() {
    uninstallBsModalEventPropagation();
    if (typeof document === "undefined" || typeof document.addEventListener !== "function")
        return;
    document.addEventListener("show.bs.modal", modalShow);
    document.addEventListener("shown.bs.modal", modalShown);
    document.addEventListener("hide.bs.modal", modalHide);
    document.addEventListener("hidden.bs.modal", modalHidden);
}

function uninstallBsModalEventPropagation() {
    if (typeof document === "undefined" || typeof document.removeEventListener !== "function")
        return;
    document.removeEventListener("show.bs.modal", modalShow);
    document.removeEventListener("shown.bs.modal", modalShown);
    document.removeEventListener("hide.bs.modal", modalHide);
    document.removeEventListener("hidden.bs.modal", modalHidden);
}

installBsModalEventPropagation();