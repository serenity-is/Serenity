import { bindThis } from "@serenity-is/domwise";
import { PubSub } from "../../base/pubsub";
import { Dialog, DialogButton, DialogOptions, Fluent, Validator, type RenderableContent, defaultNotifyOptions, getjQuery, nsSerenity, positionToastContainer, nowOrThen } from "../../base";
import { isMobileView, validateOptions } from "../../compat";
import { IDialog } from "../../interfaces";
import { CloseButtonAttribute, MaximizableAttribute, PanelAttribute, ResizableAttribute, StaticPanelAttribute } from "../../types/attributes";
import { TabsExtensions } from "../helpers/tabsextensions";
import { CommonActionKeys, ToolButton, Toolbar } from "../widgets/toolbar";
import { Widget, WidgetProps } from "../widgets/widget";
import { applyCssSizes, discardUnopenedDialog, handleUIDialogResponsive } from "./basedialog-internal";
import { DialogExtensions } from "./dialogextensions";
import { Attributes } from "../../types/attributes";

/**
 * Base class for dialog widgets, providing dialog/modal/panel behavior,
 * validation, tabs, and toolbar integration.
 * @typeParam P - Widget props type.
 */
export class BaseDialog<P> extends Widget<P> {
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity, [IDialog, Attributes.deferInit("optional")]);

    static override createDefaultElement() { return document.body.appendChild(<div hidden />) as HTMLDivElement; }

    declare protected tabs: Fluent<HTMLElement>;
    declare protected toolbar: Toolbar;
    declare protected validator: any;
    declare protected dialog: Dialog;

    /**
     * Static event raised after any dialog is initialized, e.g. when the form, the tabs and the toolbar of an entity
     * dialog are there, for a feature that adds a tab or a button to some dialogs, e.g. a help or an assistant.
     */
    public static readonly onAfterInit = new PubSub<DialogEvent>();
    /** Whether the options of the dialog ask for its window to be disposed when it is closed. */
    declare protected autoDisposeWindow: boolean;

    /** Raised after this dialog is initialized. */
    public readonly onAfterInit = new PubSub<DialogEvent>();

    /** Whether {@link onAfterInit} is raised. */
    private afterInitRaised: boolean;

    /**
     * Whether the dialog raises {@link onAfterInit} itself when its initialization ends, after its property items are
     * loaded, which PropertyDialog and EntityDialog set; else it is raised when the dialog is opened first, at the
     * latest. It matters only when the property items are loaded asynchronously in a dialog that initializes in its
     * constructor (the deprecated useAsync), as they may come after the dialog is opened.
     * @internal
     */
    protected raisesAfterInitItself: boolean;

    /**
     * Creates a base dialog widget.
     * @param props - Widget props forwarded to the base widget.
     */
    constructor(props?: WidgetProps<P>) {
        super(props);

        this.domNode.setAttribute("id", this.domNode.getAttribute("id") || this.uniqueName);
        if (!this.usesDeferredInit)
            this.#sharedInit();
    }

    /**
     * Initializes a dialog that defers its initialization (see {@link Widget.isDeferredInit}): its contents, and then what
     * the constructor does for the others.
     */
    protected override deferredInit(): void | PromiseLike<void> {
        return nowOrThen(super.deferredInit(), () => this.domNode ? this.#sharedInit() : undefined);
    }

    /**
     * The initialization that the constructor does, or {@link deferredInit} for a dialog that defers it: the validator,
     * tabs and toolbar. It is private, so that a subclass can't override it, which would run in the constructor of
     * this class, before the subclass's own fields are initialized.
     */
    #sharedInit(): void {
        this.initValidator();
        this.initTabs();
        this.initToolbar();
    }

    /**
     * Raises {@link onAfterInit} once the deferred initialization is done, including the code of the subclasses after
     * their `await super.deferredInit()`.
     * @internal
     */
    protected override deferredInitDone(): void {
        super.deferredInitDone();
        this.raiseAfterInit();
    }

    /**
     * Cleans up tabs, toolbar, validator, and dialog resources.
     */
    public override destroy(): void {
        this.onAfterInit?.clear();
        TabsExtensions.destroy(this.tabs);
        this.tabs = null;

        if (this.toolbar) {
            this.toolbar.destroy();
            this.toolbar = null;
        }

        if (this.validator) {
            this.validator?.destroy?.();
            this.byId('Form').remove();
            this.validator = null;
        }

        const dialog = this.dialog;
        if (dialog) {
            Fluent.off(this.domNode, "." + this.uniqueName);
            this.dialog = null;
            dialog.dispose();
        }

        Fluent.off(window, '.' + this.uniqueName);

        super.destroy();
    }

    /**
     * Hook for subclasses to add CSS classes; the class goes to the dialog/modal/panel element.
     */
    protected override addCssClass(): void {
        // class goes to dialog / modal / panel element
    }

    /**
     * Returns the initial dialog title.
     * @returns The initial title text.
     */
    protected getInitialDialogTitle() {
        return "";
    }

    /**
     * Whether the dialog renders as a static panel.
     * @returns True when static.
     */
    protected isStaticPanel() {
        return this.getCustomAttribute(StaticPanelAttribute)?.value === true;
    }

    /**
     * Whether the dialog opens as a panel when the one that opens it doesn't tell, see `dialogOpen`. It is the value of
     * the `PanelAttribute` of the class by default.
     * @returns True for a panel, false for a modal dialog, undefined to leave it to the dialog provider.
     */
    protected getPreferPanel(): boolean | undefined {
        return this.getCustomAttribute(PanelAttribute)?.value;
    }

    /**
     * Returns the options used to create the underlying dialog.
     * @returns Dialog options.
     */
    protected getDialogOptions(): DialogOptions {
        return {
            preferPanel: this.isStaticPanel() ? true : this.getPreferPanel(),
            autoOpen: false,
            buttons: this.getDialogButtons(),
            closeButton: this.isStaticPanel() ? false : this.getCustomAttribute(CloseButtonAttribute)?.value,
            // the router leaves out the static panels by this class
            dialogClass: (this.getCssClass() ?? "") + " flex-layout" + (this.isStaticPanel() ? " s-static-panel" : ""),
            element: this.domNode,
            size: "lg",
            onClose: (result) => {
                this.onDialogClose(result)
            },
            onOpen: () => {
                this.onDialogOpen()
            },
            width: Math.min(window.innerWidth, 920),
            providerOptions: (type) => {
                if (type === "uidialog") {
                    const opt: any = {};
                    applyCssSizes(opt, this.getCssClass());
                    opt.resizable = this.getCustomAttribute(ResizableAttribute)?.value;
                    return opt;
                }
            },
            title: this.titleContent ?? this.dialogTitle ?? this.getInitialDialogTitle() ?? '',
            subtitle: this.subtitleContent
        }
    }

    /**
     * Initializes the underlying dialog element.
     */
    protected initDialog(): void {
        this.domNode.hidden = false;

        if (this.dialog?.type == "uidialog") {
            this.initUIDialog();
            Fluent.on(this.domNode.closest(".ui-dialog"), "resize." + this.uniqueName, bindThis(this).arrange);
        }
    }

    /**
     * Initializes jQuery UI dialog-specific behavior.
     */
    protected initUIDialog(): void {
        const element = getjQuery()(this.domNode);
        DialogExtensions.dialogResizable(element);
        Fluent.on(window, "resize." + this.uniqueName, () => {
            if (element.width() > 0 && element.height() > 0)
                this.handleResponsive();
        });
        Fluent.on(this.domNode, "dialogopen." + this.uniqueName, bindThis(this).handleResponsive);

        if (this.getCustomAttribute(MaximizableAttribute)?.value) {
            DialogExtensions.dialogMaximizable(element);
        }
    }

    /**
     * Opens the dialog, optionally as a panel.
     * @param asPanel - When true, opens as a panel instead of a modal dialog.
     */
    public dialogOpen(asPanel?: boolean): void {
        // a dialog that defers its initialization and is not initialized yet opens once it is
        if (!this.initNow()) {
            this.initAsync().then(() => this.domNode && this.dialogOpen(asPanel), () => discardUnopenedDialog(this));
            return;
        }

        if (!this.raisesAfterInitItself)
            this.raiseAfterInit();

        if (!this.dialog) {
            const opt = this.getDialogOptions();
            if (asPanel != null)
                opt.preferPanel = asPanel;
            this.autoDisposeWindow = opt.autoDispose ?? Dialog.defaults.autoDispose;
            this.dialog = new Dialog((this as any).disposesWindowItself ? { ...opt, autoDispose: false } : opt);
            this.initDialog();
            // the hotkeys work in all of it, and not only in the form, which is all there was when the toolbar was created
            const root = this.domNode?.closest(".ui-dialog, .modal, .s-Panel");
            root && this.toolbar?.setHotkeyContext?.(root);
            this.placeButtons();
            this.placeSidePane();
        }
        this.dialog.open();
    }

    /**
     * Raises {@link onAfterInit} of the class and of the dialog, once. A dialog that raises it itself, e.g. PropertyDialog, calls
     * it when its initialization ends; others may call it at the end of their constructor, else it is called when the
     * dialog is opened first.
     */
    protected raiseAfterInit(): void {
        if (this.afterInitRaised || !this.domNode)
            return;
        this.afterInitRaised = true;
        for (const event of [BaseDialog.onAfterInit, this.onAfterInit]) {
            // an error in what is added to a dialog, e.g. a tab, doesn't keep the dialog from opening
            try {
                event.notify({ dialog: this });
            }
            catch (error) {
                console.error(error);
            }
        }
    }

    /**
     * Hook invoked when the dialog opens; focuses the first input and arranges layout.
     */
    protected onDialogOpen(): void {
        if (!isMobileView())
            this.element.findFirst('input:not([type=hidden]), textarea, select').focus();
        this.arrange();
        TabsExtensions.selectTab(this.tabs, 0);
    }

    /** Attaches a dialog/modal/panel close event handler. See Dialog.close for more info. */
    onClose(handler: (result?: string, e?: Event) => void, opt?: { before?: boolean, oneOff?: boolean }) {
        Dialog.onClose(this.element, handler, opt);
    }

    /** Attaches a dialog/modal/panel open event handler. See Dialog.open for more info. */
    onOpen(handler: (e?: Event) => void, opt?: { before?: boolean, oneOff?: boolean }) {
        Dialog.onOpen(this.element, handler, opt);
    }

    /**
     * Returns the toolbar buttons for this dialog.
     * @returns Tool button definitions.
     */
    protected getToolbarButtons(): ToolButton[] {
        return [];
    }

    /**
     * Whether the dialog has its toolbar in its title bar, next to its title, instead of above its form, so that with
     * the buttons whose `placement` is `footer` it looks like a modal with a header and a footer, also as a panel.
     * It is false by default; an entity dialog tells it by `EntityDialog.defaultOptions.buttonPlacement`.
     */
    protected useButtonPlacement(): boolean {
        return false;
    }

    /** The buttons of the toolbar whose `placement` is `footer`, which go into the footer of the dialog. */
    declare protected footerTools: HTMLElement;

    /**
     * Initializes the toolbar from the Toolbar element.
     */
    protected initToolbar(): void {
        const toolbarDiv = this.findById('Toolbar');
        if (!toolbarDiv)
            return;

        const hotkeyContext = this.domNode.closest('.ui-dialog') ??
            this.domNode.closest('.modal') ?? this.domNode;

        // the previous and next record buttons stay the last ones, after the buttons a subclass added to the others
        const buttons = this.getToolbarButtons() ?? [];
        const navigation = buttons.findIndex(x => x?.action === CommonActionKeys.RecordNavigation);
        if (navigation >= 0 && navigation < buttons.length - 1)
            buttons.push(...buttons.splice(navigation, 1));

        this.toolbar = new Toolbar({
            element: toolbarDiv, buttons, hotkeyContext,
            // the buttons of a toolbar that is in the title bar are also items of its actions menu, and the style
            // sheet shows the items instead of the buttons in a narrow title bar, e.g. on a phone, where the title
            // has little room; a button with `inActionsMenu: false` stays
            inActionsMenu: tb => this.useButtonPlacement() && tb.placement !== "footer" && tb.inActionsMenu == null ?
                "narrow" : undefined,
            buttonElement: (button, tb) => {
                if (tb.placement !== "footer")
                    return;
                // they wait under the form until the dialog, and so its footer, is created, see placeButtons
                if (!this.footerTools)
                    this.domNode.append(this.footerTools = <div class="s-dialog-footer-tools" /> as HTMLElement);
                this.footerTools.append(button);
            }
        }).init();
    }

    /**
     * Puts the buttons whose `placement` is `footer` into the footer of the dialog, and the toolbar into its title
     * bar if {@link useButtonPlacement} tells so. It is called once, when the dialog is created, as a modal or a panel.
     */
    protected placeButtons(): void {
        const node = this.domNode.closest<HTMLElement>(".modal-content, .s-Panel");
        if (!node)
            return;

        if (this.footerTools) {
            let footer = node.querySelector<HTMLElement>(":scope > .modal-footer, :scope > .panel-footer");
            if (!footer)
                node.append(footer = <div class="panel-footer" /> as HTMLElement);
            footer.append(this.footerTools);
            node.classList.add("s-has-footer-tools");
        }

        const header = node.querySelector<HTMLElement>(":scope > .modal-header, :scope > .panel-titlebar");
        if (this.toolbar?.domNode && header && this.useButtonPlacement()) {
            // after the title, before the close button
            const close = header.querySelector(":scope > .btn-close, :scope > .close, :scope > .panel-titlebar-close");
            header.insertBefore(this.toolbar.domNode, close);
            node.classList.add("s-has-header-toolbar");
            this.toolbar.updateActionsMenu();
        }
    }

    /**
     * Returns the content of a pane that is shown beside the form of the dialog, e.g. a summary of the record that
     * stays in view while its tabs are switched; null, the default, for a dialog without one. It is called once, when
     * the dialog is created, so a pane whose content changes returns an element and updates what is in it.
     */
    protected getSidePane(): Exclude<RenderableContent, string> | null {
        return null;
    }

    /** The pane beside the form, `aside.s-dialog-side-pane`, if {@link getSidePane} returned one. */
    declare protected sidePane: HTMLElement;

    /**
     * Puts the pane {@link getSidePane} returns into the body of the dialog, after its form, and marks the body with
     * `s-has-side-pane`. Its content is in `div.s-dialog-side-pane-content`. The themes lay them out side by side.
     */
    protected placeSidePane(): void {
        if (this.sidePane)
            return;
        const content = this.getSidePane();
        if (content == null || (content as any) === false)
            return;
        this.sidePane = <aside class="s-dialog-side-pane">
            <div class="s-dialog-side-pane-content">{content}</div>
        </aside> as HTMLElement;
        this.domNode.append(this.sidePane);
        this.domNode.classList.add("s-has-side-pane");
    }

    /**
     * Returns the validator options for the form.
     * @returns Validator options.
     */
    protected getValidatorOptions(): any {
        return {};
    }

    /**
     * Initializes the form validator.
     */
    protected initValidator(): void {
        const form = this.findById('Form');
        if (form instanceof HTMLFormElement) {
            const valOptions = this.getValidatorOptions();
            this.validator = new Validator(form, validateOptions(valOptions));
        }
    }

    /**
     * Resets all validation state.
     */
    protected resetValidation() {
        this.validator && (this.validator as any).resetAll();
    }

    /**
     * Validates the form.
     * @returns True when the form is valid.
     */
    protected validateForm() {
        return this.validator == null || !!this.validator.form();
    }

    /**
     * Triggers layout on all elements that require it.
     */
    public arrange(): void {
        this.domNode.querySelectorAll(".require-layout").forEach((el: HTMLElement) => {
            Fluent.isVisibleLike(el) && Fluent.trigger(el, 'layout');
        });
    }

    /**
     * Hook invoked when the dialog closes; destroys the dialog and removes its element.
     * @param result - The close result.
     */
    protected onDialogClose(result?: string) {
        document.dispatchEvent(new Event('click'));

        window.setTimeout(() => {
            const domNode = this.domNode;
            this.destroy();
            if (domNode) {
                Fluent.remove(domNode);
            }
            positionToastContainer(defaultNotifyOptions, false);
        }, 0);
    }

    /**
     * Returns the dialog buttons for this dialog.
     * @returns Dialog button definitions.
     */
    protected getDialogButtons(): DialogButton[] {
        return [];
    }

    /**
     * Closes the dialog with the given result.
     * @param result - The close result.
     */
    public dialogClose(result?: string): void {
        this.dialog?.close(result ?? null);
    }

    /**
     * Returns the current dialog title.
     * @returns The dialog title.
     */
    public get dialogTitle(): string {
        return this.dialog?.title() ?? this.domNode.dataset.dialogtitle;
    }

    /**
     * Sets the dialog title: a text, or an element or fragment, e.g. a text with a badge after it, whose text is
     * what the getter returns.
     */
    public set dialogTitle(value: RenderableContent) {
        // kept for a dialog that is not opened yet
        this.titleContent = value instanceof Node ? value : null;
        this.domNode.dataset.dialogtitle = value instanceof Node ? value.textContent : value;
        this.dialog?.title(value ?? '');
    }

    declare private titleContent: Exclude<RenderableContent, string>;
    declare private subtitleContent: RenderableContent;

    /**
     * Sets a short subtitle under the title of the dialog, e.g. whose record it is, see `Dialog.subtitle`.
     * @param value - The subtitle, or null or an empty string to remove it.
     */
    public setSubtitle(value: RenderableContent): void {
        this.subtitleContent = value;
        this.dialog?.subtitle(value);
    }

    /**
     * Initializes the tabs from the Tabs element.
     */
    protected initTabs(): void {
        const tabsDiv = this.findById('Tabs');
        if (!tabsDiv)
            return;
        this.tabs = TabsExtensions.initialize(tabsDiv, bindThis(this).arrange);
    }

    /**
     * Handles responsive layout for the dialog.
     */
    protected handleResponsive(): void {
        handleUIDialogResponsive(this.domNode);
    }
}

/** @deprecated use BaseDialog */
export const TemplatedDialog = BaseDialog;

/** The arguments of the events of a dialog, e.g. {@link BaseDialog.onAfterInit}. */
export interface DialogEvent {
    dialog: BaseDialog<any>;
}
