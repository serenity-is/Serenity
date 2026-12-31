import { Authorization, ButtonTexts, commonIcons, DeleteRequest, DeleteResponse, DialogOptions, EntityDialogTexts, Fluent, LanguageList, RetrieveColumnSelection, RetrieveRequest, RetrieveResponse, SaveRequest, SaveResponse, ServiceOptions, TranslationConfig, UndeleteRequest, UndeleteResponse, confirmDialog, getCustomAttribute, getInstanceType, getTypeFullName, localText, notifySuccess, nsSerenity, serviceCall, stringFormat, type PropertyItem, type PropertyItemsData, nowOrThen, type RenderableContent } from "../../base";
import { PubSub } from "../../base/pubsub";
import { Router, ValidationHelper, canLoadScriptData, getFormData, getFormDataAsync, validatorAbortHandler } from "../../compat";
import { IEditDialog, IReadOnly } from "../../interfaces";
import { DataChangeInfo } from "../../types";
import { Attributes, PanelAttribute } from "../../types/attributes";
import { IRowDefinition } from "../datagrid/irowdefinition";
import { EditorUtils } from "../editors/editorutils";
import { FileUploadEditor, MultipleFileUploadEditor } from "../editors/uploadeditors";
import type { RecordNavigationSource, RecordPosition } from "../helpers/recordnavigationsource";
import { SubDialogHelper } from "../helpers/subdialoghelper";
import { TabsExtensions } from "../helpers/tabsextensions";
import { PropertyGrid, PropertyGridMode, PropertyGridOptions } from "../widgets/propertygrid";
import { CommonActionKeys, hotkeyNamesOf, type Toolbar, ToolButton, toolButtonHotkeyText } from "../widgets/toolbar";
import { Widget, WidgetProps } from "../widgets/widget";
import { BaseDialog } from "./basedialog";
import { discardUnopenedDialog } from "./basedialog-internal";
import { EntityLocalizer, EntityLocalizerOptions } from "./entitylocalizer";
import { SaveInitiator, applyChangesToolButton, cloneToolButton, deleteToolButton, editToolButton, cancelToolButton, localizationToolButton, saveAndCloseToolButton, saveAndNewToolButton, saveAndNextToolButton, saveSplitToolButton, undeleteToolButton } from "./entitytoolbuttons";

/**
 * Runs a callback that expects the entity to be loaded: at once, or for a dialog that defers its initialization and is
 * not initialized yet, after it loads what it was asked to load before (see loadResponse). It is not a method as
 * EntityGridDialog borrows the methods that use it.
 */
function afterLoad(dialog: Widget<any>, callback: () => void) {
    if (dialog["initialized"])
        dialog.domNode && callback();
    else
        dialog.initAsync().then(() => dialog.domNode && callback(), () => { });
}

/** A callback that is called once, as both the form of a dialog and its record can fail. */
function failsOnce(fail: (ex?: any) => void): (ex?: any) => void {
    let failed = false;
    return fail && (ex => {
        if (failed)
            return;
        failed = true;
        fail(ex);
    });
}

/**
 * Updates the buttons of a dialog that depend on its navigation source. The others are left as they are, as a dialog may
 * have shown or hidden them in its updateInterface. It is not a method, as a dialog may have one with the same name.
 */
function updateNavigationButtons(dialog: EntityDialog<any, any>): void {
    if (!dialog.domNode)
        return;
    dialog["toolbar"]?.updateInterface([CommonActionKeys.RecordNavigation, CommonActionKeys.PreviousRecord,
        CommonActionKeys.NextRecord, CommonActionKeys.SaveAndNext]);
    // it hides the buttons again while the translations are edited
    dialog["localizer"]?.updateInterface();
}

/** What a dialog waits for before it is destroyed, see keepWhile. */
interface ChangingDialog {
    changesInProgress?: number;
    destroyAfterChanges?: () => void;
    /** Ends the waits for the handlers of an application, which may never answer. */
    endHandlerWaits?: Set<() => void>;
}

/** How long a closed dialog waits for the handlers of an application, in milliseconds. */
const handlerWaitLimit = 60000;

/**
 * Keeps a dialog that is closed until its save or delete is answered, so that the ones that listen to it, e.g. its grid, are
 * told about the change. The promise of a handler of an application may never end, e.g. when the user refuses a question, so it is only
 * waited for up to a limit after the dialog is closed, unless a request of the dialog itself still runs.
 */
function keepWhile<T>(dialog: Widget<any>, promise: PromiseLike<T>, isHandler = false): PromiseLike<T> {
    if (typeof promise?.then !== "function")
        return promise;
    const changing = dialog as unknown as ChangingDialog;
    changing.changesInProgress = (changing.changesInProgress ?? 0) + 1;
    const waits = changing.endHandlerWaits ??= new Set();
    let ended = false;
    const done = () => {
        if (ended)
            return;
        ended = true;
        waits.delete(done);
        if (--changing.changesInProgress <= 0) {
            const destroy = changing.destroyAfterChanges;
            changing.destroyAfterChanges = null;
            destroy?.();
        }
    };
    isHandler && waits.add(done);
    promise.then(done, done);
    return promise;
}

/** The arguments of the handler of `EntityDialog.enableUnsavedChangesGuard`. */
export interface UnsavedChangesGuardArgs {
    dialog: EntityDialog<any, any>;
    /** Set to true to leave the dialog without the guard. */
    cancel: boolean;
}

/** The button that shows that a dialog saves: the one that was clicked, or the split button that has it in its menu. */
function saveButtonOf(dialog: Record<string, Fluent>, initiator: SaveInitiator): HTMLElement {
    const clicked = ({
        "apply-changes": dialog.applyChangesButton,
        "save-and-new": dialog.saveAndNewButton,
        "save-and-next": dialog.saveAndNextButton
    } as Record<string, Fluent>)[initiator]?.getNode()?.closest<HTMLElement>(".tool-button");
    return clicked && !clicked.matches(".menu-tool-button") ? clicked : dialog.saveAndCloseButton?.getNode();
}

/**
 * Base dialog for editing entities, integrating property grids, save/delete
 * operations, localization, and toolbar buttons.
 * @typeParam TItem - Entity row type.
 * @typeParam P - Widget props type.
 */
export class EntityDialog<TItem, P = {}> extends BaseDialog<P> implements IEditDialog, IReadOnly {
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity, [IEditDialog, IReadOnly, Attributes.panel, Attributes.deferInit("optional")]);

    declare private _entity: TItem;
    declare private _entityId: any;

    declare protected propertyItemsData: PropertyItemsData;
    declare protected propertyGrid: PropertyGrid;

    /**
     * Settings for all entity dialogs, which an application sets in its script initialization. They are not merged
     * into the options of a dialog: each dialog reads them when it needs them. A dialog changes one for itself by
     * overriding the method that the setting names, e.g. `useSaveSplitButton` for `saveSplitButton`.
     */
    public static readonly defaultOptions = {
        /**
         * Whether the save and apply changes buttons of the dialogs are one split button: its main part saves and
         * closes, and its arrow opens "Save & Keep Open", which is the apply changes button, "Save & New" and
         * "Save & Next". With `buttonPlacement`, "Save & Keep Open" is where `applyChangesPlacement` tells instead. A
         * dialog can tell it for itself by overriding `useSaveSplitButton`. Default is null, which is false.
         */
        saveSplitButton: null as boolean,
        /**
         * Whether the dialogs place their buttons like a modal with a header and a footer, also as a panel: the save
         * button, as a primary button, and a cancel button in the footer, the toolbar with the other buttons in the
         * title bar, next to the title, and the duplicate and delete buttons in the actions menu of the toolbar. See
         * also `applyChangesPlacement`. A
         * dialog can tell it for itself by overriding `useButtonPlacement`. Default is null, which is false.
         */
        buttonPlacement: null as boolean,
        /**
         * Where the dialogs with `buttonPlacement` have their apply changes button, which does not close the dialog like the
         * ones in the footer: `hint` has it as a small button in the hint of its hotkey at the start of the footer, e.g.
         * "Ctrl S to save & keep open", and as a button of the footer where the hint is not shown, e.g. on a phone. `toolbar`
         * has it as the first button of the toolbar, as an icon with a tooltip.
         * A dialog can tell it for itself by overriding `getApplyChangesPlacement`. Default is null, which is `hint`.
         */
        applyChangesPlacement: null as "hint" | "toolbar",
        /**
         * Whether the dialogs keep a record with unsaved changes from being left by mistake: closing such a dialog
         * shows "Keep editing" and "Discard changes" in place of its cancel button, with a message, and every
         * further try shakes "Discard changes"; a dialog with no cancel button in its footer asks to discard in a
         * confirmation. Leaving the page asks too. A dialog can tell it for itself by overriding
         * `useUnsavedChangesGuard`. Default is null, which is false. `EntityDialog.enableUnsavedChangesGuard` turns
         * it on with a handler that can leave some dialogs out.
         */
        unsavedChangesGuard: null as boolean,
        /**
         * Whether the dialogs that have a `navigationSource`, e.g. the grid they were opened from, have previous and
         * next record buttons that load the record before or after theirs in it. A dialog can tell it for itself by
         * overriding `useRecordNavigation`. Default is null, which is true.
         */
        recordNavigation: null as boolean,
        /**
         * The most visible fields of a form that opens as a modal dialog, though the entity dialogs open as panels: a
         * dialog with no tabs and at most this many fields in its form, unless its class asks for a panel itself, i.e.
         * has a panel attribute of its own and not only the one of `EntityDialog`. Opening it with `dialogOpen(true)`,
         * or `openDialogAsPanel` of an inplace add, still makes it a panel. A dialog can tell it for itself by
         * overriding `getPreferPanel`. Default is null, which is 6; 0 turns it off.
         */
        smallFormFields: null as number,
        /**
         * Called with the standard toolbar buttons of each dialog, e.g. to give the apply changes button a title, a
         * button a hint or another icon, or to add or remove a button. It can change the buttons in place or return
         * other ones. It runs before the save button becomes a split button and before the buttons are placed in the
         * footer, title bar and actions menu, so a title given to the apply changes button is also its title as an item
         * of the split button, while `saveSplitButton` and `buttonPlacement` still decide where they are. The dialog is
         * the second argument; it is an `EntityGridDialog` for one, which shares these buttons. A dialog can still
         * override `getToolbarButtons` for itself. Default is null.
         */
        entityToolbarButtons: null as (buttons: ToolButton[], dialog: EntityDialog<any, any>) => ToolButton[] | void
    };

    private static unsavedChangesGuardHandler: (args: UnsavedChangesGuardArgs) => void;

    /**
     * Turns the guard of the unsaved changes on for the entity dialogs, see
     * `EntityDialog.defaultOptions.unsavedChangesGuard`. A handler can leave a dialog out by setting `cancel`, e.g.
     * by its type; a dialog class can do so itself by overriding `useUnsavedChangesGuard`.
     * @param handler - Called once for each dialog that is created.
     */
    public static enableUnsavedChangesGuard(handler?: (args: UnsavedChangesGuardArgs) => void): void {
        EntityDialog.defaultOptions.unsavedChangesGuard = true;
        if (handler) {
            const prev = EntityDialog.unsavedChangesGuardHandler;
            EntityDialog.unsavedChangesGuardHandler = prev ? (args => { prev(args); if (!args.cancel) handler(args); }) : handler;
        }
    }

    /** Whether the guard is used by the dialog, as its handler told when it was first asked. */
    declare private unsavedGuardUsed: boolean;

    /** What the dialog would save, as it was when its record was loaded, see `hasUnsavedChanges`. */
    declare private unsavedGuardState: string;
    declare private unsavedGuardChecks: (() => boolean)[];
    declare private unsavedGuardLeaving: boolean;
    /** Whether the guard of the unsaved changes is shown in the footer. */
    declare private unsavedGuardShown: boolean;
    /** What "Discard changes" does instead of closing the dialog, see `leaveGuarded`. */
    declare private unsavedGuardLeave: () => void;
    declare private unsavedGuardMessage: HTMLElement;
    declare private unsavedGuardUnload: (e: BeforeUnloadEvent) => void;

    declare private navSource: RecordNavigationSource;
    declare private navUnsubscribe: () => void;
    /** The index the record last had in the navigation source, to step from when it is not there any more. */
    declare private navLastIndex: number;
    declare private navBusy: boolean;

    /**
     * The list of records the dialog steps through with its previous and next record buttons, e.g. the grid or the
     * view it was opened from. An entity grid sets itself for the dialogs it opens, unless one is set already; null
     * for a dialog without these buttons. See also `useRecordNavigation`.
     */
    public get navigationSource(): RecordNavigationSource {
        return this.navSource ?? null;
    }

    public set navigationSource(value: RecordNavigationSource) {
        if (this.navSource === value)
            return;
        this.navUnsubscribe?.();
        this.navUnsubscribe = null;
        this.navSource = value;
        this.navLastIndex = null;
        if (value?.subscribeRecordsChanged)
            this.navUnsubscribe = value.subscribeRecordsChanged(() => updateNavigationButtons(this));
        updateNavigationButtons(this);
    }

    /**
     * Whether the dialog has previous and next record buttons while it has a `navigationSource`, which is by
     * `EntityDialog.defaultOptions.recordNavigation`, true by default; a dialog can override it for itself.
     */
    protected useRecordNavigation(): boolean {
        return EntityDialog.defaultOptions.recordNavigation ?? true;
    }

    /**
     * Returns where the record of the dialog is in its `navigationSource`; null when it has none, does not use it,
     * or has no record that is in it, e.g. a new one. A record that was in it and is not any more, e.g. as it does not
     * match the filters of the grid after a save, has an index of -1, and can still be stepped from.
     */
    protected getRecordPosition(): RecordPosition | null {
        if (!this.navSource || !this.isEditMode() || !this.useRecordNavigation())
            return null;

        const position = this.navSource.getRecordPosition(this.entityId);
        if (position) {
            this.navLastIndex = position.index;
            return position.total != null && position.total <= 1 ? null : position;
        }

        return this.navLastIndex == null ? null : { index: -1, total: null, hasPrevious: true, hasNext: true };
    }

    /**
     * Loads the record before or after the one of the dialog in its `navigationSource`, after its unsaved changes
     * are discarded, if it has any, see `leaveGuarded`.
     * @param direction - -1 for the record before it, 1 for the one after it.
     */
    public navigateRecord(direction: -1 | 1): void {
        this.navigateRecordOr(direction, null);
    }

    /** Steps to a record like {@link navigateRecord}, and calls `stayed` when the dialog is left with its record. */
    private navigateRecordOr(direction: -1 | 1, stayed: () => void): void {
        const source = this.navSource;
        if (!source || this.navBusy || !this.isEditMode() || !this.useRecordNavigation()) {
            stayed?.();
            return;
        }

        this.leaveGuarded(() => {
            if (this.navBusy || !this.domNode)
                return;
            this.navBusy = true;
            let finished = false;
            const done = () => {
                // a record that can't be loaded is told by both its callback and its promise
                if (finished)
                    return;
                finished = true;
                this.navBusy = false;
                this.domNode && stayed?.();
            };
            const previousId = this.entityId;
            Promise.resolve(source.getAdjacentRecordId(previousId, direction, this.navLastIndex)).then((id): any => {
                if (id == null || !this.domNode)
                    return done();
                if (this.navLastIndex != null && source.getRecordPosition(id) == null)
                    this.navLastIndex = Math.max(this.navLastIndex + direction, 0);
                return this.loadById(id, () => {
                    this.navBusy = false;
                    this.updateRecordRoute();
                }, done);
            }).then(null, done);
        });
    }

    /** Puts the ID of the record that was stepped to into the route of the dialog, in place of the one before. */
    private updateRecordRoute(): void {
        const node = this.domNode?.dataset.qroute != null ? this.domNode : this.domNode?.closest<HTMLElement>("[data-qroute]");
        const route = node?.dataset.qroute;
        if (!route || this.entityId == null)
            return;

        // the route of an edit dialog, which may come after the ID of its grid, or an item type, e.g. "Grid@edit/5"
        const updated = route.replace(/(^|[@\/])edit\/[^@]*$/, (_, before) => before + "edit/" + encodeURIComponent(String(this.entityId)));
        if (updated === route)
            return;

        node.dataset.qroute = updated;
        Router?.replaceLast?.(updated);
    }

    /**
     * Returns the button with the previous and next record buttons of the dialog, a `stepper` with where its record
     * is in its `navigationSource` between them, e.g. "3 of 120". It is shown while the record is in a list of more
     * than one. Like the other buttons of a dialog with its toolbar in its title bar, it is in the actions menu in a
     * narrow one; a dialog can return it with `inActionsMenu: false` to keep it there, or return null to have none.
     */
    protected getRecordNavigationButton(): ToolButton | null {
        return {
            type: "stepper",
            action: CommonActionKeys.RecordNavigation,
            cssClass: "record-navigation-button",
            visible: () => this.getRecordPosition() != null,
            text: () => {
                const position = this.getRecordPosition();
                if (!position || position.index < 0)
                    return null;
                return position.total == null ? "" + (position.index + 1) :
                    stringFormat(EntityDialogTexts.RecordPosition, position.index + 1, position.total);
            },
            items: [{
                action: CommonActionKeys.PreviousRecord,
                cssClass: "previous-record-button",
                icon: commonIcons.previous,
                hint: EntityDialogTexts.PreviousRecordButton,
                hotkey: "alt+pageup",
                disabled: () => !this.getRecordPosition()?.hasPrevious,
                onClick: () => this.navigateRecord(-1)
            }, {
                action: CommonActionKeys.NextRecord,
                cssClass: "next-record-button",
                icon: commonIcons.next,
                hint: EntityDialogTexts.NextRecordButton,
                hotkey: "alt+pagedown",
                disabled: () => !this.getRecordPosition()?.hasNext,
                onClick: () => this.navigateRecord(1)
            }]
        };
    }

    /** The number of the save calls that did not end yet, which is set only after the first one. */
    declare private savesInProgress: number;
    declare private changesInProgress: number;
    declare private destroyAfterChanges: () => void;
    declare private endHandlerWaits: Set<() => void>;
    declare protected saveAndCloseButton: Fluent;
    declare protected applyChangesButton: Fluent;
    declare protected saveAndNewButton: Fluent;
    declare protected saveAndNextButton: Fluent;
    /** The hint of the hotkey of the save button in the footer; null when the dialog has none. */
    declare private saveHotkeyHint: HTMLElement;
    /** The toolbar whose changes the hint follows. */
    declare private hintToolbar: Toolbar;
    /** Whether the hint tells that the hotkey keeps the dialog open. */
    declare private saveHintKeepsOpen: boolean;
    /** A copy of the entity the dialog was opened with for a new record, which "Save & New" loads again. */
    declare private newEntityTemplate: TItem;
    /** Set by a dialog that opens this one to clone its record, whose values are not those of a new record. */
    declare private loadingClone: boolean;
    declare protected deleteButton: Fluent;
    declare protected undeleteButton: Fluent;
    declare protected cloneButton: Fluent;
    declare protected editButton: Fluent;

    declare protected localizer: EntityLocalizer;
    declare protected localizerButton: Fluent;

    /**
     * Static event raised after any entity dialog loads an entity, a new one or one by its id, once the dialog has
     * updated its interface for it.
     */
    public static readonly onAfterLoadEntity = new PubSub<EntityDialogEvent>();
    /** Raised after this dialog loads an entity. */
    public readonly onAfterLoadEntity = new PubSub<EntityDialogEvent>();

    /**
     * Creates an entity dialog and loads property items.
     * @param props - Widget props forwarded to the base dialog.
     */
    constructor(props?: WidgetProps<P>) {
        super(props);

        this.raisesAfterInitItself = true;
        if (!this.usesDeferredInit)
            this.#sharedInit();
    }

    /**
     * Initializes a dialog that defers its initialization (see {@link Widget.isDeferredInit}): its form and localizer, with the
     * property items it loads asynchronously, and then {@link afterInit}, either of which may be async.
     */
    protected override deferredInit(): void | PromiseLike<void> {
        return nowOrThen(super.deferredInit(), () => this.domNode ? this.#sharedInit() : undefined);
    }

    /**
     * The initialization that the constructor does, or {@link deferredInit} for a dialog that defers it: its form and localizer,
     * with the property items, and then {@link afterInit}. A dialog that defers its initialization loads the property
     * items asynchronously and waits for them, its editors and afterInit, which may be async. It is private, so that a
     * subclass can't override it, which would run in the constructor of this class, before the subclass's own fields
     * are initialized.
     */
    #sharedInit(): void | Promise<void> {
        // the dialog may be destroyed while its property items or editors load, e.g. as it is closed at once
        if (this.usesDeferredInit)
            return this.getPropertyItemsDataAsync()
                .then(itemsData => this.domNode ? this.propertyItemsReady(itemsData) : undefined)
                .then(() => this.domNode ? this.afterInit() : undefined);

        this.syncOrAsyncThen(this.getPropertyItemsData, this.getPropertyItemsDataAsync, itemsData => {
            if (!this.domNode)
                return;
            this.propertyItemsReady(itemsData);
            this.afterInit();
            this.raiseAfterInit();
        });
    }

    /**
     * The entity type of the dialog, e.g. "Northwind.Order", which is the class name of the dialog without its root
     * namespace and "Dialog" suffix, unless the dialog gives another one.
     */
    public get entityType(): string {
        return this.getEntityType();
    }

    /**
     * Called once property items are available; initializes the property grid and localizer.
     * @param itemsData - Property items data.
     */
    protected propertyItemsReady(itemsData: PropertyItemsData): void | PromiseLike<void> {
        this.propertyItemsData = itemsData;
        this.initPropertyGrid();
        this.initLocalizer();

        // the editors of a dialog that defers its initialization may load, e.g. their lookups, so it is initialized once they are
        if (this.usesDeferredInit)
            return this.propertyGrid?.getEditorsLoading() ?? undefined;
    }

    /**
     * Hook invoked after the dialog is initialized, which may be async in a dialog that defers its initialization, see
     * {@link Widget.isDeferredInit}.
     */
    protected afterInit(): void | PromiseLike<void> {
    }

    /**
     * Whether property items should be loaded asynchronously.
     * @returns True when async loading is used; false by default.
     * @deprecated Defer the initialization instead, see {@link Widget.isDeferredInit}, which loads them asynchronously and waits for
     * them.
     */
    /**
     * Whether the dialog opens as a panel when the one that opens it doesn't tell. A small form opens as a modal dialog,
     * unless the class asks for a panel itself, see `EntityDialog.defaultOptions.smallFormFields`.
     */
    protected override getPreferPanel(): boolean | undefined {
        const attr = this.getCustomAttribute(PanelAttribute);
        // only the default of the entity dialogs gives way to a small form, not a panel that a class asks for
        if (attr?.value && attr === getCustomAttribute(EntityDialog, PanelAttribute, false) && this.isSmallForm())
            return false;
        return attr?.value;
    }

    /**
     * Whether the form is small enough to open as a modal dialog: no tabs, and at most
     * `EntityDialog.defaultOptions.smallFormFields` visible fields.
     */
    protected isSmallForm(): boolean {
        const limit = EntityDialog.defaultOptions.smallFormFields ?? 6;
        if (!(limit > 0) || this.tabs?.getNode?.() || !this.propertyGrid)
            return false;
        const items = this.propertyGrid.get_items?.() ?? [];
        return items.filter(x => x.visible !== false).length <= limit;
    }

    protected useAsync(): boolean {
        return false;
    }

    /**
     * Cleans up the property grid, localizer, and toolbar buttons.
     */
    override destroy(): void {
        if (this.unsavedGuardUnload) {
            window.removeEventListener("beforeunload", this.unsavedGuardUnload);
            delete this.unsavedGuardUnload;
        }
        delete this.unsavedGuardLeave;
        delete this.unsavedGuardMessage;
        this.navUnsubscribe?.();
        delete this.navUnsubscribe;
        delete this.navSource;
        this.onAfterLoadEntity?.clear();
        this.propertyGrid?.destroy();
        delete this.propertyGrid;
        this.localizer?.destroy();
        delete this.localizer;
        delete this.toolbar;
        Object.keys(this).filter(k => Object.prototype.hasOwnProperty.call(this, k) && k.endsWith("Button")).forEach(k => delete (this as any)[k]);
        super.destroy();
    }

    /**
     * Returns the current entity.
     * @returns The entity.
     */
    get entity(): TItem {
        return this._entity;
    }

    /** Sets the current entity. */
    protected set entity(value: TItem) {
        this._entity = value || new Object() as any;
    }

    /** @deprecated use entityId */
    protected get_entityId(): any {
        return this.entityId;
    }

    /**
     * Returns the current entity id.
     * @returns The entity id.
     */
    get entityId(): any {
        return this._entityId;
    }

    /** Sets the current entity id. */
    protected set entityId(value: any) {
        this._entityId = value;
    }

    /**
     * Returns the value of the entity name field.
     * @returns The name field value.
     */
    protected getEntityNameFieldValue(): any {
        return ((this.entity as any)[this.getNameProperty()] ?? '').toString();
    }

    /**
     * Returns the title for the dialog based on the current mode.
     * @returns The dialog title.
     */
    protected getEntityTitle(): RenderableContent {
        if (!this.isEditMode())
            return stringFormat(EntityDialogTexts.NewRecordTitle, this.getEntitySingular());
        const titleFormat = (this.isViewMode() || this.readOnly || !this.hasSavePermission()) ?
            EntityDialogTexts.ViewRecordTitle : EntityDialogTexts.EditRecordTitle;
        const title = this.getEntityNameFieldValue() ?? '';
        return stringFormat(titleFormat, this.getEntitySingular(), !title ? '' : (' (' + title + ')'));
    }

    /**
     * Updates the dialog title from the entity.
     */
    protected updateTitle(): void {
        this.dialogTitle = this.getEntityTitle();
        this.setSubtitle(this.getEntitySubtitle());
    }

    /**
     * Returns the subtitle shown under the title of the dialog, e.g. whose record it is. None by default.
     * @returns The subtitle, or null for none.
     */
    protected getEntitySubtitle(): RenderableContent {
        return null;
    }

    /**
     * Whether the dialog is in clone mode.
     * @returns True when cloning.
     */
    protected isCloneMode(): boolean {
        return false;
    }

    /**
     * Whether the dialog is editing an existing entity.
     * @returns True when editing.
     */
    protected isEditMode(): boolean {
        return this.entityId != null && !this.isCloneMode();
    }

    /**
     * Whether the current entity is soft-deleted.
     * @returns True when deleted.
     */
    protected isDeleted(): boolean {
        if (this.entityId == null)
            return false;

        const isDeletedProperty = this.getIsDeletedProperty();
        if (isDeletedProperty)
            return !!(this.entity as any)[isDeletedProperty];

        const value = (this.entity as any)[this.getIsActiveProperty()];
        if (value == null)
            return false;

        return value < 0;
    }

    /**
     * Whether the dialog is creating a new entity.
     * @returns True when new.
     */
    protected isNew(): boolean {
        return this.entityId == null;
    }

    /**
     * Whether the entity is new or soft-deleted.
     * @returns True when new or deleted.
     */
    protected isNewOrDeleted(): boolean {
        return this.isNew() || this.isDeleted();
    }

    /**
     * Returns the delete request for the current entity.
     * @returns The delete request.
     */
    protected getDeleteRequest(): DeleteRequest {
        return {
            EntityId: this.entityId
        };
    }

    /**
     * Returns the options for the delete service call.
     * @param callback - Callback invoked on success.
     * @returns Service options.
     */
    protected getDeleteOptions(callback: (response: DeleteResponse) => void): ServiceOptions<DeleteResponse> {
        const request = this.getDeleteRequest();
        return {
            service: this.getDeleteServiceMethod(),
            request: request,
            onSuccess: response => {
                this.unsavedGuardState = null;
                this.hideUnsavedChangesGuard?.();
                this.onDeleteSuccess(response);
                callback?.(response);
                Fluent.trigger(this.domNode, "ondatachange", {
                    entityId: request.EntityId,
                    entity: this.entity,
                    operationType: 'delete'
                } satisfies Partial<DataChangeInfo>);
            }
        }
    }

    /**
     * Executes the delete service call.
     * @param options - Service options.
     * @param callback - Callback invoked on success.
     * @returns A promise resolving to the delete response.
     */
    protected deleteHandler(options: ServiceOptions<DeleteResponse>, callback: (response: DeleteResponse) => void): PromiseLike<DeleteResponse> {
        return keepWhile(this, serviceCall(options));
    }

    /**
     * Returns the delete service method name.
     * @returns The service method.
     */
    protected getDeleteServiceMethod() {
        return this.getService() + '/Delete';
    }

    /**
     * Deletes the current entity.
     * @param callback - Callback invoked on success.
     * @returns A promise resolving to the delete response.
     */
    protected doDelete(callback: (response: DeleteResponse) => void): PromiseLike<DeleteResponse> {
        const options = this.getDeleteOptions(callback);
        return keepWhile(this, this.deleteHandler(options, callback), true);
    }

    /**
     * Hook invoked after a successful delete.
     * @param response - The delete response.
     */
    protected onDeleteSuccess(response: DeleteResponse): void {
    }

    /**
     * Returns the row definition for this dialog.
     * @returns The row definition, or null.
     */
    protected getRowDefinition(): IRowDefinition {
        return null;
    }

    declare private _entityType: string;

    /**
     * Returns the entity type name derived from the dialog class name.
     * @returns The entity type.
     */
    protected getEntityType(): string {

        if (this._entityType != null)
            return this._entityType;

        let name = getTypeFullName(getInstanceType(this));
        const px = name.indexOf('.');
        if (px >= 0)
            name = name.substring(px + 1);

        // don't like this kind of convention, make it obsolete soon...
        if (name.endsWith('Dialog') || name.endsWith('Control'))
            name = name.substring(0, name.length - 6);
        else if (name.endsWith('Panel'))
            name = name.substring(0, name.length - 5);

        return (this._entityType = name);
    }

    declare private _formKey: string;

    /**
     * Returns the form key used to load property items.
     * @returns The form key.
     */
    protected getFormKey(): string {
        if (this._formKey != null)
            return this._formKey;

        return this._formKey = this.getEntityType();
    }

    declare private _localTextDbPrefix: string;

    /**
     * Returns the local text database prefix for this dialog.
     * @returns The local text db prefix.
     */
    protected getLocalTextDbPrefix(): string {
        if (this._localTextDbPrefix != null)
            return this._localTextDbPrefix;

        this._localTextDbPrefix = this.getLocalTextPrefix() ?? '';

        if (this._localTextDbPrefix.length > 0 && !this._localTextDbPrefix.endsWith('.'))
            this._localTextDbPrefix = 'Db.' + this._localTextDbPrefix + '.';

        return this._localTextDbPrefix;
    }

    /**
     * Returns the local text prefix for this dialog.
     * @returns The local text prefix.
     */
    protected getLocalTextPrefix(): string {
        const rowDefinition = this.getRowDefinition();
        if (rowDefinition)
            return rowDefinition.localTextPrefix;
        return this.getEntityType();
    }

    declare private _entitySingular: string;

    /**
     * Returns the localized singular name for the entity.
     * @returns The entity singular name.
     */
    protected getEntitySingular(): string {
        if (this._entitySingular != null)
            return this._entitySingular;

        return this._entitySingular = localText(this.getLocalTextDbPrefix() + 'EntitySingular', this.getEntityType());
    }

    declare private _nameProperty: string;

    /**
     * Returns the name property for the entity.
     * @returns The name property name.
     */
    protected getNameProperty(): string {
        if (this._nameProperty != null)
            return this._nameProperty;

        const rowDefinition = this.getRowDefinition();
        if (rowDefinition)
            return this._nameProperty = rowDefinition.nameProperty ?? '';

        return this._nameProperty = 'Name';
    }

    declare private _idProperty: string;

    /**
     * Returns the id property for the entity.
     * @returns The id property name.
     */
    protected getIdProperty(): string {
        if (this._idProperty != null)
            return this._idProperty;

        const rowDefinition = this.getRowDefinition();
        if (rowDefinition)
            return this._idProperty = rowDefinition.idProperty ?? '';

        return this._idProperty = 'ID';
    }

    declare private _isActiveProperty: string;

    /**
     * Returns the is-active property for the entity.
     * @returns The is-active property name.
     */
    protected getIsActiveProperty(): string {
        if (this._isActiveProperty != null)
            return this._isActiveProperty;

        const rowDefinition = this.getRowDefinition();
        return this._isActiveProperty = rowDefinition ? (rowDefinition.isActiveProperty ?? '') : '';
    }

    protected getIsDeletedProperty(): string {
        return this.getRowDefinition()?.isDeletedProperty;
    }

    /**
     * Returns the concurrency version property for the entity, if any.
     * @returns The concurrency version property name.
     */
    protected getConcurrencyVersionProperty(): string {
        return this.getRowDefinition()?.concurrencyVersionProperty;
    }

    declare private _service: string;

    protected getService() {
        if (this._service != null)
            return this._service;

        return this._service = (this.getEntityType() ?? '').replaceAll('.', '/');
    }

    /**
     * Loads an entity or id into the dialog.
     * @param entityOrId - Entity instance or identifier to load.
     * @param done - Callback invoked when loading completes.
     * @param fail - Optional callback invoked on failure.
     * @returns A promise resolving to the retrieve response.
     */
    load(entityOrId: any, done: () => void, fail?: (ex: any) => void): PromiseLike<RetrieveResponse<TItem>> {

        const action = () => {

            if (entityOrId == null) {
                this.loadResponse({});
                done && afterLoad(this, done);
                fail && this.initAsync().then(null, fail);
                return Promise.resolve<RetrieveResponse<TItem>>(null);
            }

            const scriptType = typeof (entityOrId);
            if (scriptType === 'string' || scriptType === 'number') {
                const failOnce = failsOnce(fail);
                const promise = this.loadById(entityOrId, () => {
                    done?.();
                }, (failOnce ?? null) as () => void);
                failOnce && this.initAsync?.().then(null, failOnce);
                return promise;
            }

            this.loadResponse({ Entity: entityOrId || new Object() });
            done && afterLoad(this, done);
            fail && this.initAsync().then(null, fail);
            return Promise.resolve<RetrieveResponse<TItem>>(null);
        };

        if (fail == null) {
            return action();
        }

        try {
            return action();
        }
        catch (ex1) {
            fail(ex1);
            return Promise.reject(ex1);
        }
    }

    /**
     * Loads a new empty entity and opens the dialog.
     * @param asPanel - When true, opens as a panel.
     */
    loadNewAndOpenDialog(asPanel?: boolean): void {
        this.loadResponse({});
        this.dialogOpen(asPanel);
    }

    /**
     * Loads an entity and opens the dialog.
     * @param entity - The entity to load.
     * @param asPanel - When true, opens as a panel.
     */
    loadEntityAndOpenDialog(entity: TItem, asPanel?: boolean): void {
        this.loadResponse({ Entity: entity });
        this.dialogOpen(asPanel);
    }

    /**
     * Loads a retrieve response into the dialog.
     * @param data - The retrieve response data.
     */
    protected loadResponse(data: any): void {
        // it was closed while the record was loading
        if (!this.domNode || this.destroyAfterChanges)
            return;

        // a dialog that defers its initialization and is not initialized yet loads it once it is
        if (!this.initNow()) {
            this.initAsync().then(() => this.domNode && this.loadResponse(data), () => discardUnopenedDialog(this));
            return;
        }

        data = data || {};
        this.onLoadingData(data);
        const entity = data.Entity || new Object();
        this.beforeLoadEntity(entity);
        // what a new record was opened with, e.g. the ID of its master record, before it is edited
        const template = !this.loadingClone ? { ...entity } : null;
        this.loadingClone = false;
        this.loadEntity(entity);
        this.entity = entity;
        this.newEntityTemplate = this.isNew() ? template : null;
        this.afterLoadEntity();
        this.localizer?.recordLoaded?.();
        EntityDialog.onAfterLoadEntity.notify({ dialog: this });
        this.onAfterLoadEntity.notify({ dialog: this });
        // EntityGridDialog borrows this method and the ones that save and delete, and has no guard
        this.resetUnsavedChanges?.();
    }

    /**
     * Whether the dialog keeps its record from being left with unsaved changes, see
     * `EntityDialog.defaultOptions.unsavedChangesGuard`, which a dialog can override for itself.
     */
    protected useUnsavedChangesGuard(): boolean {
        if (this.unsavedGuardUsed != null)
            return this.unsavedGuardUsed;
        if (!EntityDialog.defaultOptions.unsavedChangesGuard)
            return false;
        const args: UnsavedChangesGuardArgs = { dialog: this, cancel: false };
        EntityDialog.unsavedChangesGuardHandler?.(args);
        return this.unsavedGuardUsed = !args.cancel;
    }

    /**
     * Returns what tells the unsaved changes of the dialog: what it would save, as a string, which is compared with
     * the one taken when the record was loaded. Override to add what is edited outside the form.
     */
    protected getUnsavedChangesState(): string {
        try {
            return JSON.stringify(this.getSaveEntity());
        }
        catch {
            return null;
        }
    }

    /**
     * Takes what the dialog would save now as its saved state, so it has no unsaved changes until it is edited
     * again. It is called when a record is loaded; call it after changing the form in code, e.g. after a value is
     * saved by a service of its own and put into the form.
     */
    protected resetUnsavedChanges(): void {
        this.unsavedGuardState = this.useUnsavedChangesGuard?.() ? this.getUnsavedChangesState() : null;
        this.hideUnsavedChangesGuard();
    }

    /**
     * Whether the dialog has changes that are not saved. It is false for a dialog without the guard, see
     * `useUnsavedChangesGuard`, and after a save or a delete until a record is loaded again.
     */
    public hasUnsavedChanges(): boolean {
        if (!this.domNode || this.unsavedGuardLeaving)
            return false;
        if (this.unsavedGuardState != null && !this.readOnly && !this.isViewMode() &&
            (this.getUnsavedChangesState() !== this.unsavedGuardState || this.localizer?.hasPendingChanges()))
            return true;
        return this.hasOtherUnsavedChanges();
    }

    /**
     * Adds a check of something that is edited in the dialog outside its form and saved on its own, e.g. a note that
     * is being written in a tab: while it returns true, the dialog has unsaved changes, see `hasUnsavedChanges`, also
     * right after its record is saved, and in view mode. It is only asked in a dialog that uses the guard, see
     * `useUnsavedChangesGuard`.
     * @param check - Returns whether there is something that would be lost.
     */
    public addUnsavedChangesCheck(check: () => boolean): void {
        check && (this.unsavedGuardChecks ??= []).push(check);
    }

    private hasOtherUnsavedChanges(): boolean {
        if (!this.domNode || this.unsavedGuardLeaving || !this.useUnsavedChangesGuard?.())
            return false;
        // also what is being edited in the editors of the form, e.g. a line of a grid
        const checks = [() => this.propertyGrid?.hasPendingEdits?.(), ...(this.unsavedGuardChecks ?? [])];
        return checks.some(check => {
            try {
                return !!check();
            }
            catch {
                return false;
            }
        });
    }

    /**
     * Runs an action that leaves the record of the dialog, e.g. one that loads another record into it: at once when
     * there are no unsaved changes, and otherwise when "Discard changes" of the guard is clicked.
     * @param leave - The action; null closes the dialog.
     * @param result - The result the dialog is closed with when there is no action.
     */
    public leaveGuarded(leave?: () => void, result?: string): void {
        leave ??= () => this.dialogClose(result);
        if (!this.hasUnsavedChanges()) {
            leave();
            return;
        }

        const discard = () => {
            this.unsavedGuardState = null;
            this.hideUnsavedChangesGuard?.();
            // what the checks tell about is discarded too, and they are not asked again while leaving
            this.unsavedGuardLeaving = true;
            try {
                leave();
            }
            finally {
                this.unsavedGuardLeaving = false;
            }
        };

        if (!this.footerTools?.querySelector(".tool-button[data-action='" + CommonActionKeys.DiscardChanges + "']")) {
            confirmDialog(EntityDialogTexts.DiscardConfirmation, discard, { defaultButton: "no" });
            return;
        }

        this.unsavedGuardLeave = discard;
        if (!this.unsavedGuardMessage) {
            this.unsavedGuardMessage = <span class="s-unsaved-changes-message" role="status">
                {EntityDialogTexts.UnsavedChangesMessage}</span> as HTMLElement;
            this.footerTools.prepend(this.unsavedGuardMessage);
        }
        this.unsavedGuardMessage.hidden = false;
        const shown = this.unsavedGuardShown;
        this.unsavedGuardShown = true;
        this.footerTools.classList.add("s-unsaved-changes-guard");
        !shown && this.updateInterface();

        // each try to leave shakes the button that would do it
        this.footerTools.classList.remove("s-nudge");
        void this.footerTools.offsetWidth;
        this.footerTools.classList.add("s-nudge");

        // the safe choice has the focus, so that Enter never discards; the two can be reached and pressed by the
        // keyboard, as they answer a question
        for (const action of [CommonActionKeys.KeepEditing, CommonActionKeys.DiscardChanges]) {
            const button = this.footerTools.querySelector<HTMLElement>(".tool-button[data-action='" + action + "']");
            if (!button || button.tabIndex === 0)
                continue;
            button.tabIndex = 0;
            button.setAttribute("role", "button");
            button.addEventListener("keydown", e => {
                if (e.key !== "Enter" && e.key !== " ")
                    return;
                e.preventDefault();
                button.click();
            });
        }
        !shown && this.footerTools.querySelector<HTMLElement>(
            ".tool-button[data-action='" + CommonActionKeys.KeepEditing + "']")?.focus();
    }

    /** Its window is disposed after the answer of a save or delete that it is closed before, see initDialog. */
    private get disposesWindowItself() { return true; }

    /** @inheritdoc */
    protected override onDialogClose(result?: string): void {
        if (this.changesInProgress > 0) {
            this.destroyAfterChanges = () => super.onDialogClose(result);
            const waits = this.endHandlerWaits;
            waits?.size && setTimeout(() => [...waits].forEach(end => end()), handlerWaitLimit);
        }
        else
            super.onDialogClose(result);
    }

    /** @inheritdoc */
    public override dialogClose(result?: string): void {
        // it is closed already, and only waits for the answer of its save or delete
        !this.destroyAfterChanges && super.dialogClose(result);
    }

    /** Hides the guard of the unsaved changes, as "Keep editing" does. */
    protected hideUnsavedChangesGuard(): void {
        delete this.unsavedGuardLeave;
        if (!this.unsavedGuardShown)
            return;
        this.unsavedGuardShown = false;
        this.unsavedGuardMessage && (this.unsavedGuardMessage.hidden = true);
        this.footerTools?.classList.remove("s-unsaved-changes-guard", "s-nudge");
        this.domNode && this.updateInterface();
    }

    protected override initDialog(): void {
        super.initDialog();

        const frame = this.dialog;
        this.autoDisposeWindow !== false && this.onClose(() => {
            const dispose = () => frame?.dispose();
            const destroy = this.destroyAfterChanges;
            if (destroy)
                this.destroyAfterChanges = () => { destroy(); setTimeout(dispose, 0); };
            else
                setTimeout(dispose, 0);
        });

        if (!this.useUnsavedChangesGuard?.())
            return;

        this.onClose((result, e) => {
            // a dialog that is closed by its save or delete, e.g. one of a grid editor that saves into its grid, is
            // only kept open by what is edited outside its form, e.g. a note that is written but not added
            if (result === "delete" || !((result === "save-and-close" || result === "save" || result === "done") ?
                this.hasOtherUnsavedChanges() : this.hasUnsavedChanges()))
                return;
            e.preventDefault();
            e.stopImmediatePropagation();
            this.leaveGuarded(null, result);
        }, { before: true });

        this.unsavedGuardUnload = e => {
            if (!this.domNode?.isConnected || this.domNode.closest("[hidden]") || !this.hasUnsavedChanges())
                return;
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", this.unsavedGuardUnload);
    }

    /**
     * Loads an entity into the property grid.
     * @param entity - The entity to load.
     */
    protected loadEntity(entity: TItem): void {
        const idField = this.getIdProperty();
        if (idField != null)
            this.entityId = ((entity as any)[idField]);

        this.entity = entity;
        const mode = this.isEditMode() ? PropertyGridMode.update : PropertyGridMode.insert;
        this.propertyGrid?.set_mode(mode);
        this.localizer?.setMode(mode);
        this.propertyGrid?.load(entity);
    }

    /**
     * Hook invoked before loading an entity; clears localization state.
     * @param entity - The entity being loaded.
     */
    protected beforeLoadEntity(entity: TItem): void {
        this.localizer?.clearValue();
    }

    /**
     * Hook invoked after loading an entity; updates the interface and title.
     */
    protected afterLoadEntity(): void {
        this.updateInterface();
        this.updateTitle();
    }

    /**
     * Loads an entity by id and opens the dialog.
     * @param entityId - The entity id to load.
     * @param asPanel - When true, opens as a panel.
     * @param callback - Optional callback invoked on success.
     * @param fail - Optional callback invoked on failure.
     * @returns A promise resolving to the retrieve response.
     */
    public loadByIdAndOpenDialog(entityId: any, asPanel?: boolean, callback?: (response: RetrieveResponse<TItem>) => void, fail?: () => void): PromiseLike<RetrieveResponse<TItem>> {
        const failOnce = failsOnce(() => {
            if (this.domNode && !Fluent.isVisibleLike(this.domNode))
                discardUnopenedDialog(this);
            fail?.();
        });
        const promise = this.loadById(entityId,
            response => {
                this.dialogOpen(asPanel);
                callback?.(response);
            }, failOnce);
        this.initAsync?.().then(null, failOnce);
        return promise;
    }

    /**
     * Hook invoked when data starts loading.
     * @param data - The retrieve response data.
     */
    protected onLoadingData(data: RetrieveResponse<TItem>): void {
    }

    /**
     * Returns the options for the retrieve service call.
     * @param id - The entity id to load.
     * @param callback - Callback invoked on success.
     * @returns Service options.
     */
    protected getLoadByIdOptions(id: any, callback: (response: RetrieveResponse<TItem>) => void): ServiceOptions<RetrieveResponse<TItem>> {
        return {
            blockUI: true,
            service: this.getRetrieveServiceMethod(),
            request: this.getLoadByIdRequest(id),
            onSuccess: response => {
                this.loadResponse(response);
                callback && afterLoad(this, () => callback(response));
            },
            onCleanup: () => this.validator != null && validatorAbortHandler(this.validator)
        };
    }

    /**
     * Returns the retrieve request for an entity id.
     * @param id - The entity id.
     * @returns The retrieve request.
     */
    protected getLoadByIdRequest(id: any): RetrieveRequest {
        return {
            EntityId: id
        };
    }

    /**
     * Reloads the current entity by id.
     */
    protected reloadById(): void {
        this.loadById(this.entityId);
    }

    /**
     * Returns the retrieve service method name.
     * @returns The service method.
     */
    protected getRetrieveServiceMethod() {
        return this.getService() + '/Retrieve';
    }

    /**
     * Loads an entity by id.
     * @param id - The entity id.
     * @param callback - Optional callback invoked on success.
     * @param fail - Optional callback invoked on failure.
     * @returns A promise resolving to the retrieve response.
     */
    loadById(id: any, callback?: (response: RetrieveResponse<TItem>) => void, fail?: () => void): PromiseLike<RetrieveResponse<TItem>> {
        return this.loadByIdHandler(this.getLoadByIdOptions(id, callback), callback, fail);
    }

    /**
     * Executes the retrieve service call.
     * @param options - Service options.
     * @param callback - Callback invoked on success.
     * @param fail - Callback invoked on failure.
     * @returns A promise resolving to the retrieve response.
     */
    protected loadByIdHandler(options: ServiceOptions<RetrieveResponse<TItem>>, callback: (response: RetrieveResponse<TItem>) => void, fail: () => void): PromiseLike<RetrieveResponse<TItem>> {
        const response = serviceCall<RetrieveResponse<TItem>>(options);
        fail && ((response as any)?.fail ? (response as any).fail(fail) : response.then(null, fail));
        return response;
    }

    /**
     * Retrieves existing localizations for the current entity.
     * @returns A promise resolving to the localizations keyed by language.
     */
    protected async retrieveLocalizations(): Promise<Record<string, Partial<TItem>>> {
        const opt: ServiceOptions<RetrieveResponse<TItem>> = {
            ...this.getLoadByIdOptions(this.entityId, null),
            onSuccess: void 0,
            onCleanup: void 0
        };

        opt.request = {
            ...opt.request,
            ColumnSelection: RetrieveColumnSelection.keyOnly,
            IncludeColumns: ['Localizations']
        };
        return (await serviceCall(opt)).Localizations;
    }

    /**
     * Returns the options for the entity localizer.
     * @returns Localizer options.
     */
    protected getLocalizerOptions(): EntityLocalizerOptions {
        return {
            byId: id => this.byId(id),
            idPrefix: this.idPrefix,
            getButton: () => this.localizerButton,
            getEntity: () => this.entity,
            getLanguages: () => this.getLanguages(),
            getPropertyGrid: () => this.byId("PropertyGrid"),
            // with the ones in the footer, but not the ones of the unsaved changes guard, as it asks about translations too
            getToolButtons: () => this.toolbar.element.findAll(".tool-button").concat(
                Array.from(this.footerTools?.querySelectorAll<HTMLElement>(".tool-button") ?? [])
                    .filter(x => x.dataset.action !== CommonActionKeys.KeepEditing && x.dataset.action !== CommonActionKeys.DiscardChanges)),
            isNew: () => this.isNew(),
            mapSourceItem: item => this.mapSourceItem(item),
            pgOptions: this.getPropertyGridOptions(),
            retrieveLocalizations: () => this.retrieveLocalizations(),
            validateForm: () => this.validateForm()
        };
    }

    /**
     * Initializes the entity localizer.
     */
    protected initLocalizer(): void {
        if (this.findById('PropertyGrid'))
            this.localizer = new EntityLocalizer(this.getLocalizerOptions());
    }

    /**
     * Returns the list of languages for localization.
     * @returns The language list.
     */
    protected getLanguages(): LanguageList {
        return TranslationConfig.getLanguageList?.() || [];
    }

    /**
     * Maps a property item to the item used in the localization grid. The default returns
     * the item as is (return null for the same effect). Override to clear or modify
     * permissions / insertable / updatable flags, or to exclude items by returning an item
     * with `localizable: false`.
     * @param item - Property item.
     * @returns The item to use, or null to use the item as is.
     */
    protected mapSourceItem(item: PropertyItem): PropertyItem {
        return item;
    }

    /**
     * Initializes the property grid from the PropertyGrid element.
     */
    protected initPropertyGrid(): void {
        const pgDiv = this.findById('PropertyGrid');
        if (!pgDiv)
            return;
        const pgOptions = this.getPropertyGridOptions();
        this.propertyGrid = (new PropertyGrid({ element: pgDiv, ...pgOptions })).init();
    }

    /**
     * Returns the property items for this dialog.
     * @returns The property items.
     */
    protected getPropertyItems(): PropertyItem[] {
        return this.propertyItemsData?.items || [];
    }

    /**
     * Loads the property items data, either from script data or local items.
     * @returns The property items data.
     */
    protected getPropertyItemsData(): PropertyItemsData {
        const formKey = this.getFormKey();

        if (this.getFormKey === EntityDialog.prototype.getFormKey &&
            this.getPropertyItems !== EntityDialog.prototype.getPropertyItems &&
            !canLoadScriptData('Form.' + formKey)) {
            return {
                items: this.getPropertyItems(),
                additionalItems: []
            }
        }

        return formKey ? getFormData(formKey) : { items: [], additionalItems: [] };
    }

    /**
     * Asynchronously loads the property items data, which a dialog that defers its initialization uses. A subclass that
     * gives its items by overriding only the sync {@link getPropertyItemsData}, or {@link getPropertyItems} without a
     * script to load, gets them here too, as the sync loader would.
     * @returns A promise resolving to the property items data.
     */
    protected async getPropertyItemsDataAsync(): Promise<PropertyItemsData> {
        if (this.getPropertyItemsData !== EntityDialog.prototype.getPropertyItemsData &&
            this.getPropertyItemsDataAsync === EntityDialog.prototype.getPropertyItemsDataAsync)
            return this.getPropertyItemsData();

        const formKey = this.getFormKey();
        if (this.getFormKey === EntityDialog.prototype.getFormKey &&
            this.getPropertyItems !== EntityDialog.prototype.getPropertyItems &&
            !canLoadScriptData('Form.' + formKey))
            return { items: this.getPropertyItems(), additionalItems: [] };

        return formKey ? await getFormDataAsync(formKey) : { items: [], additionalItems: [] };
    }

    /**
     * Returns the options for the property grid.
     * @returns Property grid options.
     */
    protected getPropertyGridOptions(): PropertyGridOptions {
        return {
            idPrefix: this.idPrefix,
            items: this.getPropertyItems(),
            mode: PropertyGridMode.insert,
            localTextPrefix: 'Forms.' + this.getFormKey() + '.',
            // the editors of a dialog that defers its initialization may defer their initialization too, e.g. load their lookups
            deferInit: this.usesDeferredInit,
            // the one of the form class, if it has a LabelPlacementAttribute
            labelPlacement: this.propertyItemsData?.labelPlacement
        };
    }

    /**
     * Commits pending edits in the property grid.
     * @returns True when the commit succeeds.
     */
    protected async commitEdits(): Promise<boolean> {
        if (this.propertyGrid && (await this.propertyGrid.commitEdits()) === false) {
            return false;
        }

        return true;
    }

    /**
     * Validates the form before saving.
     * @returns True when the form is valid.
     */
    protected validateBeforeSave(): boolean {
        return true;
    }

    /**
     * Returns the create service method name.
     * @returns The service method.
     */
    protected getCreateServiceMethod() {
        return this.getService() + '/Create';
    }

    /**
     * Returns the update service method name.
     * @returns The service method.
     */
    protected getUpdateServiceMethod() {
        return this.getService() + '/Update';
    }

    /**
     * Returns the options for the save service call.
     * @param callback - Callback invoked on success.
     * @param initiator - How the save was initiated.
     * @returns Service options.
     */
    protected getSaveOptions(callback: (response: SaveResponse) => void, initiator?: SaveInitiator): ServiceOptions<SaveResponse> {
        const opt: ServiceOptions<SaveResponse> = {};
        opt.service = this.isEditMode() ? this.getUpdateServiceMethod() : this.getCreateServiceMethod();
        opt.onSuccess = response => {
            // what was edited is saved; a record that is loaded next takes its state again
            this.unsavedGuardState = null;
            this.hideUnsavedChangesGuard?.();
            this.onSaveSuccess(response, initiator);
            callback?.(response);
            Fluent.trigger(this.domNode, "ondatachange", {
                operationType: this.isEditMode() ? 'update' : 'create',
                entity: opt.request == null ? null : opt.request.Entity,
                entityId: this.isEditMode() ? this.entityId : (response == null ? null : response.EntityId)
            } satisfies Partial<DataChangeInfo>);
        };
        opt.onCleanup = () => this.validator && validatorAbortHandler(this.validator);
        opt.request = this.getSaveRequest();
        return opt;
    }

    /**
     * Returns the entity populated from the property grid.
     * @returns The saved entity.
     */
    protected getSaveEntity(): TItem {
        const entity: TItem = new Object() as any;
        this.propertyGrid?.save(entity);

        if (this.isEditMode()) {
            const idField = this.getIdProperty();
            if (idField != null && (entity as any)[idField] == null)
                (entity as any)[idField] = this.entityId;
        }

        // the concurrency version field is read only so it has no form field,
        // send it back from the loaded entity for optimistic concurrency checks
        const concurrencyVersionProperty = this.getConcurrencyVersionProperty();
        if (concurrencyVersionProperty != null && this.isEditMode() &&
            (entity as any)[concurrencyVersionProperty] == null &&
            this.entity != null &&
            (this.entity as any)[concurrencyVersionProperty] != null) {
            (entity as any)[concurrencyVersionProperty] = (this.entity as any)[concurrencyVersionProperty];
        }

        return entity;
    }

    /**
     * Returns the save request for the current entity.
     * @returns The save request.
     */
    protected getSaveRequest(): SaveRequest<TItem> {
        const entity = this.getSaveEntity();
        const req: SaveRequest<TItem> = { Entity: entity };

        if (this.isEditMode() && this.getIdProperty() != null)
            req.EntityId = this.entityId;

        this.localizer?.editSaveRequest(req);
        return req;
    }

    /**
     * Hook invoked after a successful save.
     * @param response - The save response.
     * @param initiator - How the save was initiated.
     */
    protected onSaveSuccess(response: SaveResponse, initiator?: SaveInitiator): void {
        initiator !== "save-and-close" && this.showSaveSuccessMessage(response, initiator);
    }

    /**
     * Submits the save after validation.
     * @param callback - Callback invoked on success.
     * @param initiator - How the save was initiated.
     * @returns A promise resolving to the save response.
     */
    protected save_submitHandler(callback: (response: SaveResponse) => void, initiator: SaveInitiator): PromiseLike<SaveResponse> {
        // what was edited is saved when the callback is called, also by a save handler that calls no service
        const saved = (response: SaveResponse) => {
            this.unsavedGuardState = null;
            this.hideUnsavedChangesGuard?.();
            callback?.(response);
        };
        const options = this.getSaveOptions(saved, initiator);
        // also the one of a handler that does more than calling the service
        return keepWhile(this, this.saveHandler(options, saved, initiator), true);
    }

    /**
     * Validates and saves the entity.
     * @param callback - Optional callback invoked on success.
     * @param initiator - How the save was initiated.
     * @returns A promise resolving to the save response, or false when validation fails.
     */
    protected save(callback?: (response: SaveResponse) => void, initiator?: SaveInitiator): PromiseLike<SaveResponse> | false {
        if (!ValidationHelper.submit(this.byId('Form'), () => this.validateBeforeSave(), null))
            return false;
        return this.save_submitHandler(callback, initiator);
    }

    /**
     * Executes the save service call. The button that saves is busy until the call ends, and the save buttons do nothing.
     * @param options - Service options.
     * @param callback - Callback invoked on success.
     * @param initiator - How the save was initiated.
     * @returns A promise resolving to the save response.
     */
    protected saveHandler(options: ServiceOptions<SaveResponse>, callback: (response: SaveResponse) => void, initiator: SaveInitiator): PromiseLike<SaveResponse> {
        const promise = keepWhile(this, serviceCall(options));
        const buttons = [saveButtonOf(this as any, initiator)];
        // where the hint is shown, the link in it is the button
        if (initiator === "apply-changes" && this.footerTools?.classList.contains("s-apply-in-hint"))
            buttons.push(this.saveHotkeyHint?.querySelector<HTMLElement>(".s-save-link"));
        const saving = (count: number) => {
            this.savesInProgress = (this.savesInProgress ?? 0) + count;
            for (const button of buttons)
                if (this.savesInProgress)
                    button?.setAttribute("aria-busy", "true");
                else
                    button?.removeAttribute("aria-busy");
        };
        saving(1);
        return promise.then(response => {
            saving(-1);
            return response;
        }, reason => {
            saving(-1);
            throw reason;
        });
    }

    /**
     * Shows a success message after saving.
     * @param response - The save response.
     * @param initiator - How the save was initiated.
     */
    protected showSaveSuccessMessage(response: SaveResponse, initiator?: SaveInitiator): void {
        notifySuccess(EntityDialogTexts.SaveSuccessMessage, '', null);
    }

    /**
     * Whether the save and apply changes buttons are one split button, see
     * `EntityDialog.defaultOptions.saveSplitButton`, which a dialog can override for itself.
     */
    protected useSaveSplitButton(): boolean {
        return EntityDialog.defaultOptions.saveSplitButton ?? false;
    }

    /**
     * Whether the dialog places its buttons in its footer and title bar, see
     * `EntityDialog.defaultOptions.buttonPlacement`, which a dialog can override for itself.
     */
    protected override useButtonPlacement(): boolean {
        return EntityDialog.defaultOptions.buttonPlacement ?? false;
    }

    /**
     * Where the dialog has its apply changes button when it places its buttons in its footer and title bar, see
     * `EntityDialog.defaultOptions.applyChangesPlacement`, which a dialog can override for itself.
     */
    protected getApplyChangesPlacement(): "hint" | "toolbar" {
        return EntityDialog.defaultOptions.applyChangesPlacement ?? "hint";
    }

    /**
     * Whether the dialog offers "Save & New" for a new record, in the split save button. Override to return false
     * for a dialog whose new records can't be started by the dialog alone, e.g. one that is opened with values
     * that change from one record to the next.
     */
    protected canSaveAndNew(): boolean {
        return true;
    }

    /**
     * Returns the entity "Save & New" loads after saving: a copy of what the dialog was opened with for its new
     * record, e.g. the ID of its master record, so the next one starts the same way.
     */
    protected getSaveAndNewEntity(): TItem {
        return { ...this.newEntityTemplate };
    }

    /**
     * Returns the toolbar buttons for the entity dialog.
     * @returns Tool button definitions.
     */
    protected override getToolbarButtons(): ToolButton[] {
        // EntityGridDialog borrows this method, and has none of the others
        let buttons = EntityDialog.prototype.getEntityToolbarButtons.call(this) as ToolButton[];
        // the previous and next record buttons are the last ones, before the actions menu
        const navigation = this.getRecordNavigationButton?.();
        if (navigation) {
            !this.useButtonPlacement?.() && (navigation.separator ??= true);
            buttons.push(navigation);
        }
        buttons = EntityDialog.defaultOptions.entityToolbarButtons?.(buttons, this) || buttons;
        const save = buttons.find(x => x.action === CommonActionKeys.SaveAndClose);
        const apply = buttons.find(x => x.action === CommonActionKeys.ApplyChanges);
        if (this.useButtonPlacement?.()) {
            // save is in the footer after a cancel button, as the primary button, apply changes is where its option tells, and
            // duplicate and delete are in the actions menu, delete as the last item; a dialog that overrides this method
            // can set the inActionsMenu of the duplicate button to false to have it in the title bar
            if (save) {
                Object.assign(save, { placement: "footer", kind: "primary" } satisfies ToolButton);
                const guard = !!this.useUnsavedChangesGuard?.();
                // a static panel can't be closed
                !this.isStaticPanel?.() && buttons.splice(buttons.indexOf(save), 0, cancelToolButton({
                    onClick: () => this.dialogClose("cancel"),
                    visible: () => !this.unsavedGuardShown
                }));
                // the guard of the unsaved changes takes the place of the cancel button
                guard && buttons.splice(buttons.indexOf(save), 0, {
                    title: EntityDialogTexts.KeepEditingButton,
                    action: CommonActionKeys.KeepEditing,
                    cssClass: "keep-editing-button",
                    kind: "outline",
                    placement: "footer",
                    visible: () => !!this.unsavedGuardShown,
                    onClick: () => this.hideUnsavedChangesGuard()
                }, {
                    title: ButtonTexts.Discard,
                    action: CommonActionKeys.DiscardChanges,
                    cssClass: "discard-changes-button",
                    kind: "danger",
                    placement: "footer",
                    visible: () => !!this.unsavedGuardShown,
                    onClick: () => this.unsavedGuardLeave?.()
                });
            }
            if (apply) {
                // also in a narrow title bar, as a dialog may hide the button itself, which is not told to a copy in the menu
                apply.inActionsMenu ??= false;
                buttons.splice(buttons.indexOf(apply), 1);
                if (save && this.getApplyChangesPlacement?.() === "hint") {
                    apply.title ||= EntityDialogTexts.ApplyChangesButton;
                    Object.assign(apply, { placement: "footer", kind: "outline" } satisfies ToolButton);
                    buttons.splice(buttons.indexOf(save), 0, apply);
                }
                else
                    buttons.unshift(apply);
            }
            const del = buttons.find(x => x.action === CommonActionKeys.Delete);
            del && Object.assign(del, { inActionsMenu: true, kind: "danger" } satisfies ToolButton);
            const clone = buttons.find(x => x.action === CommonActionKeys.Clone);
            clone && (clone.inActionsMenu = true);
        }

        if (!this.useSaveSplitButton?.())
            return buttons;

        if (!save || !apply)
            return buttons;

        // it is a button of its own where its option tells, when the buttons are placed
        const applyInMenu = !this.useButtonPlacement?.();
        applyInMenu && buttons.splice(buttons.indexOf(apply), 1);
        buttons[buttons.indexOf(save)] = saveSplitToolButton(save, [applyInMenu && apply, saveAndNewToolButton({
            onClick: async () => {
                if (!(await this.commitEdits()) || this.savesInProgress)
                    return;
                const entity = this.getSaveAndNewEntity();
                this.save(() => this.loadResponse({ Entity: entity }), "save-and-new");
            },
            visible: () => this.isNew() && !this.isViewMode() && this.canSaveAndNew(),
            disabled: () => !this.hasSavePermission() || this.readOnly,
            ref: el => this.saveAndNewButton = Fluent(el)
        }), saveAndNextToolButton({
            onClick: async () => {
                if (!(await this.commitEdits()) || this.savesInProgress)
                    return;
                // nothing is unsaved after the save, so the next record is loaded at once. If there is none any more, or
                // it can't be loaded, the saved one is read again, as after Apply Changes, so that what is edited
                // next is compared with it
                this.save(() => this.navigateRecordOr(1, () => this.entityId != null && this.loadById(this.entityId)),
                    "save-and-next");
            },
            visible: () => this.canSaveAndNext(),
            disabled: () => !this.hasSavePermission() || this.readOnly,
            ref: el => this.saveAndNextButton = Fluent(el)
        })]);
        return buttons;
    }

    /**
     * Whether the dialog offers "Save & Next" in the split save button, which saves its record and loads the next
     * one of its `navigationSource`: while it edits a record that has one after it there. Override to return false
     * for a dialog that should not have it.
     */
    protected canSaveAndNext(): boolean {
        return this.isEditMode() && !this.isDeleted() && !this.isViewMode() && !!this.getRecordPosition()?.hasNext;
    }

    /**
     * Returns the hint that tells the hotkey that saves beside the buttons in the footer, e.g. "Ctrl S
     * to save", for a dialog that has its save button there, see `useButtonPlacement`. It is asked when the
     * interface of the dialog is first updated, and when `keepsOpen` changes, and is hidden while the record can't be saved. The part of its text in
     * square brackets, e.g. "{0} to [save]", is a button that does what the hotkey does, when
     * `applyChangesPlacement` is `hint`. Override to return
     * null for a dialog without the hint, or something else to tell.
     * @param hotkey - "mod+s" when the save button has it, else the first hotkey of the button, and null when it has none.
     * @param keepsOpen - Whether the hotkey keeps the dialog open now, which it does not when only the save button is shown.
     */
    protected getSaveHotkeyHint(hotkey: string, keepsOpen?: boolean): RenderableContent {
        // the hotkeys of the buttons are bound with Mousetrap, and there are none without it
        if (!hotkey || (window as any)["Mousetrap"] == null)
            return null;

        // an override may call this with only the hotkey
        keepsOpen ??= this.hotkeyKeepsOpen(hotkey);
        const keys = hotkeyNamesOf(hotkey).map(x => <kbd>{x}</kbd>);
        // the link is the apply changes button where the hint is shown, so it can also be reached with the keyboard
        const isLink = this.getApplyChangesPlacement() === "hint";
        // without the link for the save button, which is there itself, the hint is of no use to a screen reader
        const link = (text: string) => text.split(/\[([^\]]*)\]/).map((part, i) => isLink && i % 2 ?
            <button type="button" class="s-save-link" tabIndex={keepsOpen ? null : -1} aria-hidden={keepsOpen ? null : "true"}
                onClick={() => this.clickSaveLink(hotkey, keepsOpen)}>{part}</button> :
            part ? <span aria-hidden="true">{part}</span> : null);
        const text = (keepsOpen && EntityDialogTexts.asTry().SaveAndKeepOpenHotkeyHint) || EntityDialogTexts.SaveHotkeyHint;
        const place = text.indexOf("{0}");
        return <>{link(place < 0 ? text : text.substring(0, place))}<span aria-hidden="true">{keys}</span>{link(place < 0 ? "" : text.substring(place + 3))}</>;
    }

    private hotkeyKeepsOpen(hotkey: string): boolean {
        return this.toolbar?.getHotkeyButton(hotkey)?.action === CommonActionKeys.ApplyChanges;
    }

    /** Does what the link in the hint says, unless the button for it is not there or is disabled since then. */
    private clickSaveLink(hotkey: string, keepsOpen: boolean): void {
        if (this.hotkeyKeepsOpen(hotkey) === !!keepsOpen)
            this.toolbar?.clickHotkeyButton(hotkey);
        else
            this.updateSaveHotkeyHint();
    }

    /**
     * Creates the hint of the hotkey of the save button when it is first needed, and shows or hides it.
     * @param again - Whether it is the second one of an update, after the dialog has shown or hidden its buttons itself.
     */
    private updateSaveHotkeyHint(again = false): void {
        // the save button with the hotkeys it has in the end, which a dialog may have changed
        const save = (this.toolbar as unknown as { options: { buttons?: ToolButton[] } })?.options?.buttons
            ?.find(x => x?.action === CommonActionKeys.SaveAndClose);

        // what it does and its own hotkey are in its tooltip, which is not on the button itself, as that has the menu of a
        // split button too. A dialog that has another title for it may do something else with it
        const saveInner = this.saveAndCloseButton?.getNode()?.querySelector<HTMLElement>(":scope > .button-inner");
        if (saveInner && save && !save.hint && !saveInner.title) {
            const keys = toolButtonHotkeyText(save);
            const standard = save.title === EntityDialogTexts.SaveButton && EntityDialogTexts.asTry().SaveAndCloseHint;
            if (standard || keys)
                saveInner.title = (standard || saveInner.textContent.trim()) + (keys ? ` (${keys})` : "");
        }

        if (!this.footerTools || !this.useButtonPlacement())
            return;

        if (this.hintToolbar !== this.toolbar) {
            this.hintToolbar = this.toolbar;
            // e.g. a dialog hides one of the buttons after a service call
            Fluent.on(this.toolbar.domNode, "actionStateChange", () => this.domNode && this.updateSaveHotkeyHint(true));
        }

        const hotkeys: string[] = save?.placement === "footer" ? [].concat(save.hotkey ?? []) : [];
        // Ctrl+S saves in every dialog, with this button or the apply changes one
        const hotkey = hotkeys.find(x => x === "mod+s") ?? (hotkeys[0] || null);
        const keepsOpen = !!hotkey && this.hotkeyKeepsOpen(hotkey);
        if (this.saveHotkeyHint === undefined || (this.saveHotkeyHint && this.saveHintKeepsOpen !== keepsOpen)) {
            const content = this.getSaveHotkeyHint(hotkey, keepsOpen);
            this.saveHotkeyHint?.remove();
            this.saveHintKeepsOpen = keepsOpen;
            this.saveHotkeyHint = content == null ? null :
                <span class="s-dialog-keys">{content}</span> as HTMLElement;
            this.saveHotkeyHint && this.footerTools.prepend(this.saveHotkeyHint);
        }

        // the style sheet hides the apply changes button that is also in the hint, where the hint is shown. A dialog may have
        // another content in it, or a translation no link
        this.footerTools.classList.toggle("s-apply-in-hint", !!this.saveHotkeyHint?.querySelector(".s-save-link") && keepsOpen &&
            this.getApplyChangesPlacement() === "hint");

        // a dialog may hide one of the buttons after this, in its own updateInterface
        !again && this.saveHotkeyHint && queueMicrotask(() => this.domNode && this.updateSaveHotkeyHint(true));

        if (!this.saveHotkeyHint)
            return;

        // the message of the unsaved changes takes its place
        const hidden = !!this.unsavedGuardShown || this.isDeleted() || this.isViewMode() ||
            !this.hasSavePermission() || !!this.readOnly;
        this.saveHotkeyHint.hidden = hidden;
        this.footerTools.classList.toggle("s-has-keys", !hidden);
    }

    private getEntityToolbarButtons(): ToolButton[] {
        return [
            saveAndCloseToolButton({
                onClick: async () => {
                    if (!(await this.commitEdits()) || this.savesInProgress)
                        return;
                    this.save(() => this.dialogClose("save-and-close"), "save-and-close")
                },
                visible: () => !this.isDeleted() && !this.isViewMode(),
                disabled: () => !this.hasSavePermission() || this.readOnly,
                ref: el => this.saveAndCloseButton = Fluent(el)
            }),
            applyChangesToolButton({
                onClick: async () => {
                    // it may be shown where the edit button was, so the second click of a double click must not save
                    if (performance.now() - this.editClickedAt < 500)
                        return;
                    if (!(await this.commitEdits()) || this.savesInProgress)
                        return;
                    this.save(response => !this.destroyAfterChanges && this.loadById(this.isEditMode() ? (response?.EntityId ?? this.entityId) : response?.EntityId), "apply-changes")
                },
                visible: () => !this.isDeleted() && !this.isViewMode(),
                disabled: () => !this.hasSavePermission() || this.readOnly,
                ref: el => this.applyChangesButton = Fluent(el)
            }),
            deleteToolButton({
                onClick: () => confirmDialog(EntityDialogTexts.DeleteConfirmation,
                    () => this.doDelete(() => this.dialogClose("delete")), { defaultButton: "no" }),
                visible: () => this.isEditMode() && !this.isDeleted() && !this.isViewMode(),
                disabled: () => !this.hasDeletePermission() || this.readOnly,
                ref: el => this.deleteButton = Fluent(el)
            }),
            undeleteToolButton({
                onClick: () => this.isDeleted() && confirmDialog(EntityDialogTexts.UndeleteConfirmation, () =>
                    this.undelete(() => this.loadById(this.entityId))),
                visible: () => this.isEditMode() && this.isDeleted() && !this.isViewMode(),
                disabled: () => !this.hasUndeletePermission() || this.readOnly,
                ref: el => this.undeleteButton = Fluent(el)
            }),
            editToolButton({
                onClick: () => {
                    if (!this.isEditMode())
                        return;
                    this.editClicked = true;
                    this.editClickedAt = performance.now();
                    this.updateInterface();
                    this.updateTitle();
                },
                visible: () => this.isViewMode(),
                disabled: () => !this.hasSavePermission() || this.readOnly,
                ref: el => this.editButton = Fluent(el)
            }),
            localizationToolButton({
                // a toggle, whose pressed class the localizer has as its state and changes itself
                type: "toggle",
                pressed: () => !!this.localizerButton?.hasClass("pressed"),
                onToggle: () => this.localizer?.buttonClick(),
                visible: () => this.localizer?.isEnabled(),
                ref: el => this.localizerButton = Fluent(el)
            }),
            cloneToolButton({
                onClick: () => {
                    if (!this.isEditMode())
                        return;
                    const cloneEntity = this.getCloningEntity();
                    const cloneDialog = Widget.create({ type: getInstanceType(this) })
                    SubDialogHelper.bubbleDataChange(SubDialogHelper.cascade(cloneDialog, this.domNode), this, true);
                    (cloneDialog as any).loadingClone = true;
                    (cloneDialog as typeof this).loadEntityAndOpenDialog(cloneEntity, null);
                },
                visible: () => false,
                disabled: () => !this.hasInsertPermission() || this.readOnly,
                ref: el => this.cloneButton = Fluent(el)
            })
        ];
    }

    /**
     * Returns a clone of the current entity with identity and state fields removed. The fields of the upload editors
     * are left out, too, as their files belong to the current entity, and only new uploads are accepted for another one.
     * @returns The cloning entity.
     */
    protected getCloningEntity(): TItem {

        const clone: any = Object.assign(Object.create(null), this.entity);

        const idField = this.getIdProperty();
        if (idField)
            delete clone[idField];

        const isActiveField = this.getIsActiveProperty();
        if (isActiveField)
            delete clone[isActiveField];

        const isDeletedField = this.getIsDeletedProperty();
        if (isDeletedField)
            delete clone[isDeletedField];

        // the version of the original, which a new record can't have
        const versionField = this.getConcurrencyVersionProperty?.();
        if (versionField)
            delete clone[versionField];

        this.propertyGrid?.enumerateItems?.((item, editor) => {
            if (!(editor instanceof FileUploadEditor || editor instanceof MultipleFileUploadEditor))
                return;
            delete clone[item.name];
            if (editor["options"].originalNameProperty)
                delete clone[editor["options"].originalNameProperty];
        });

        return clone;
    }

    /**
     * Updates the interface to reflect the current mode and permissions.
     */
    protected updateInterface(): void {
        EditorUtils.setContainerReadOnly(this.byId('Form'), false);
        this.toolbar.updateInterface();
        // EntityGridDialog borrows this method, and has no footer
        this.updateSaveHotkeyHint?.();
        TabsExtensions.setDisabled(this.tabs, 'Log', this.isNewOrDeleted());
        this.localizer?.updateInterface();
        if (!this.hasSavePermission() || this.isViewMode() || this.readOnly)
            EditorUtils.setContainerReadOnly(this.byId("Form"), true);
    }

    /**
     * Returns the undelete request for the current entity.
     * @returns The undelete request.
     */
    protected getUndeleteRequest(): UndeleteRequest {
        return { EntityId: this.entityId };
    }

    /**
     * Returns the options for the undelete service call.
     * @param callback - Optional callback invoked on success.
     * @returns Service options.
     */
    protected getUndeleteOptions(callback?: (response: UndeleteResponse) => void): ServiceOptions<UndeleteResponse> {
        const request = this.getUndeleteRequest();

        return {
            service: this.getUndeleteServiceMethod(),
            request,
            onSuccess: response => {
                callback && callback(response);
                Fluent.trigger(this.domNode, "ondatachange", {
                    entityId: this.entityId,
                    entity: this.entity,
                    operationType: 'undelete'
                });
            }
        }
    }

    /**
     * Executes the undelete service call.
     * @param options - Service options.
     * @param callback - Optional callback invoked on success.
     * @returns A promise resolving to the undelete response.
     */
    protected undeleteHandler(options: ServiceOptions<UndeleteResponse>, callback?: (response: UndeleteResponse) => void): PromiseLike<UndeleteResponse> {
        return keepWhile(this, serviceCall(options));
    }

    /**
     * Returns the undelete service method name.
     * @returns The service method.
     */
    protected getUndeleteServiceMethod() {
        return this.getService() + '/Undelete';
    }

    /**
     * Undeletes the current entity.
     * @param callback - Optional callback invoked on success.
     * @returns Void or a promise resolving to the undelete response.
     */
    protected undelete(callback?: (response: UndeleteResponse) => void): void | PromiseLike<UndeleteResponse> {
        const options = this.getUndeleteOptions(callback);
        return keepWhile(this, this.undeleteHandler(options, callback), true);
    }

    declare private _readonly: boolean;

    /** Whether the dialog is in read-only mode. */
    public get readOnly(): boolean {
        return this.get_readOnly();
    }

    /** Sets whether the dialog is in read-only mode. */
    public set readOnly(value: boolean) {
        this.set_readOnly(value);
    }

    /**
     * Returns whether the dialog is in read-only mode.
     * @returns True when read-only.
     */
    public get_readOnly() {
        return !!this._readonly;
    }

    /**
     * Sets whether the dialog is in read-only mode and updates the interface.
     * @param value - True to enable read-only mode.
     */
    public set_readOnly(value: boolean) {
        if (!!this._readonly != !!value) {
            this._readonly = !!value;
            // a dialog that defers its initialization and is not initialized yet, e.g. one that a read-only grid makes, has no
            // form yet; loading its entity updates its interface
            if (!this.initialized)
                return;
            this.updateInterface();
            this.updateTitle();
        }
    }

    /**
     * Returns the insert permission for the entity.
     * @returns The insert permission, or undefined.
     */
    protected getInsertPermission(): string {
        return this.getRowDefinition()?.insertPermission;
    }

    /**
     * Returns the update permission for the entity.
     * @returns The update permission, or undefined.
     */
    protected getUpdatePermission(): string {
        return this.getRowDefinition()?.updatePermission;
    }

    /**
     * Returns the delete permission for the entity.
     * @returns The delete permission, or undefined.
     */
    protected getDeletePermission(): string {
        return this.getRowDefinition()?.deletePermission;
    }

    /**
     * Whether the current user has delete permission.
     * @returns True when permitted.
     */
    protected hasDeletePermission() {
        const deletePermission = this.getDeletePermission();
        return deletePermission == null || Authorization.hasPermission(deletePermission);
    }

    /**
     * Returns the permission key required to undelete a row.
     * @returns Undelete permission or undefined.
     */
    protected getUndeletePermission(): string {
        return this.getRowDefinition()?.undeletePermission;
    }

    /**
     * Checks whether the current user may undelete rows.
     * @returns True when undeletion is allowed.
     */
    protected hasUndeletePermission() {
        const undeletePermission = this.getUndeletePermission();
        return undeletePermission == null || Authorization.hasPermission(undeletePermission);
    }

    /**
     * Whether the current user has insert permission.
     * @returns True when permitted.
     */
    protected hasInsertPermission() {
        const insertPermission = this.getInsertPermission();
        return insertPermission == null || Authorization.hasPermission(insertPermission);
    }

    /**
     * Whether the current user has update permission.
     * @returns True when permitted.
     */
    protected hasUpdatePermission() {
        const updatePermission = this.getUpdatePermission();
        return updatePermission == null || Authorization.hasPermission(updatePermission);
    }

    /**
     * Whether the current user has save permission (insert or update).
     * @returns True when permitted.
     */
    protected hasSavePermission(): boolean {
        return this.isNew() ? this.hasInsertPermission() : this.hasUpdatePermission();
    }

    declare protected editClicked: boolean;
    declare private editClickedAt: number;

    /**
     * Whether the dialog is in view mode (read-only display of an existing entity).
     * @returns True when in view mode.
     */
    protected isViewMode() {
        return this.useViewMode() && this.isEditMode() && !this.editClicked;
    }

    /**
     * Whether view mode is enabled for this dialog.
     * @returns True when view mode is used.
     */
    protected useViewMode() {
        return false;
    }

    /**
     * Renders the dialog contents with toolbar, form, and property grid.
     * @returns The rendered content.
     */
    protected override renderContents(): any {
        if (this.legacyTemplateRender())
            return void 0;

        const id = this.useIdPrefix();
        return (<>
            <div id={id.Toolbar} />
            <div class="s-Form">
                <form id={id.Form} action="">
                    <div id={id.PropertyGrid} />
                </form>
            </div>
        </>);
    }

    /**
     * Returns the default language list for localization.
     * @returns The default language list.
     */
    static get defaultLanguageList(): string[][] {
        return TranslationConfig.getLanguageList?.().map(x => [x.id, x.text]);
    }

    /** Sets the default language list for localization. */
    static set defaultLanguageList(value: string[][]) {
        TranslationConfig.getLanguageList = () => value?.map(x => ({ id: x[0], text: x[1] }));
    }
}

/** The event args of the events of an entity dialog, e.g. `EntityDialog.onAfterInit`. */
export interface EntityDialogEvent {
    /** The dialog that raised the event. */
    dialog: EntityDialog<any, any>;
}
