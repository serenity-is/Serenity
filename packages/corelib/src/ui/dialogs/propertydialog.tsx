import { PropertyItem, PropertyItemsData, cancelDialogButton, getInstanceType, getTypeFullName, nsSerenity, okDialogButton, nowOrThen } from "../../base";
import { canLoadScriptData, getFormData, getFormDataAsync } from "../../compat";
import { Attributes, StaticPanelAttribute } from "../../types/attributes";
import { PropertyGrid, PropertyGridOptions } from "../widgets/propertygrid";
import { WidgetProps } from "../widgets/widget";
import { BaseDialog } from "./basedialog";

/**
 * A dialog that edits a single entity's properties using a property grid,
 * with OK/Cancel buttons and optional static panel behavior.
 * @typeParam TItem - Entity row type.
 * @typeParam P - Widget props type.
 */
export class PropertyDialog<TItem, P> extends BaseDialog<P> {
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity, [Attributes.panel(false), Attributes.deferInit("optional")]);

    declare private _entity: TItem;
    declare private _entityId: any;

    declare protected propertyItemsData: PropertyItemsData;
    declare private committingEdits: boolean;
    /**
     * Whether the dialog can be closed; false for static panels.
     * @returns True when the dialog is closable.
     */
    protected isClosable() { return !this.isStatic(); }
    /**
     * Whether the dialog renders as a static (non-closable) panel.
     * @returns True when static.
     */
    protected isStatic() { return false; }

    /**
     * Creates a property dialog and loads property items.
     * @param props - Widget props forwarded to the base dialog.
     */
    constructor(props?: WidgetProps<P>) {
        super(props);
        this.raisesAfterInitItself = true;
        if (!this.usesDeferredInit)
            this.#sharedInit();
    }

    /**
     * Initializes a dialog that defers its initialization (see {@link Widget.isDeferredInit}): its form, with the property items it
     * loads asynchronously, and then {@link afterInit}, either of which may be async.
     */
    protected override deferredInit(): void | PromiseLike<void> {
        return nowOrThen(super.deferredInit(), () => this.domNode ? this.#sharedInit() : undefined);
    }

    /**
     * The initialization that the constructor does, or {@link deferredInit} for a dialog that defers it: its form,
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
     * Called once property items are available; initializes the property grid and loads the initial entity.
     * @param itemsData - Property items data.
     */
    protected propertyItemsReady(itemsData: PropertyItemsData): void | PromiseLike<void> {
        this.propertyItemsData = itemsData;
        this.initPropertyGrid();

        // the editors of a dialog that defers its initialization may load, e.g. their lookups, before they get their values
        const editorsLoading = this.usesDeferredInit ? this.propertyGrid?.getEditorsLoading() : null;
        if (editorsLoading)
            return editorsLoading.then(() => this.domNode && this.loadInitialEntity());

        this.loadInitialEntity();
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
    protected useAsync(): boolean {
        return false;
    }

    /**
     * Cleans up the property grid and delegates to the base destroy.
     */
    override destroy() {
        if (this.propertyGrid) {
            this.propertyGrid.destroy();
            this.propertyGrid = null;
        }

        super.destroy();
    }

    /**
     * Returns the dialog options with a narrower width.
     * @returns Dialog options.
     */
    protected override getDialogOptions() {
        const opt = super.getDialogOptions();
        opt.width = 400;
        return opt;
    }

    /**
     * Returns the dialog buttons; static panels have none.
     * @returns Dialog button definitions.
     */
    protected override getDialogButtons() {

        if (this.getCustomAttribute(StaticPanelAttribute)?.value === true)
            return [];

        return [
            okDialogButton({
                click: (e) => {
                    e.preventDefault();
                    this.commitEditsThen(() => this.okClick());
                }
            }),
            cancelDialogButton()
        ];
    }

    /** Calls back at once, or once what is being edited in the editors, e.g. a cell of a grid, is a part of their values. */
    private commitEditsThen(callback: () => void): void {
        if (!this.propertyGrid?.get_editors().some(x => typeof (x as any)?.commitEdits === "function")) {
            callback();
            return;
        }

        if (this.committingEdits)
            return;
        this.committingEdits = true;
        this.propertyGrid.commitEdits().then(committed => {
            this.committingEdits = false;
            committed !== false && this.domNode && callback();
        }, error => {
            this.committingEdits = false;
            throw error;
        });
    }

    /**
     * Handles the OK button click, validating before saving.
     */
    protected okClick() {
        if (!this.validateBeforeSave()) {
            return;
        }

        this.okClickValidated();
    }

    /**
     * Closes the dialog with an OK result after validation passes.
     */
    protected okClickValidated() {
        this.dialogClose("ok");
    }

    /**
     * Closes the dialog with a cancel result.
     */
    protected cancelClick() {
        this.dialogClose("cancel");
    }

    /**
     * Initializes the property grid from the PropertyGrid element.
     */
    protected initPropertyGrid() {
        const pgDiv = this.findById('PropertyGrid');
        if (!pgDiv) {
            return;
        }
        const pgOptions = this.getPropertyGridOptions();
        this.propertyGrid = (new PropertyGrid({ element: pgDiv, ...pgOptions })).init();
    }

    /**
     * Returns the form key derived from the dialog class name.
     * @returns The form key.
     */
    protected getFormKey(): string {
        let name = getTypeFullName(getInstanceType(this));
        const px = name.indexOf('.');
        if (px >= 0) {
            name = name.substring(px + 1);
        }
        if (name.endsWith('Dialog')) {
            name = name.substring(0, name.length - 6);
        }
        else if (name.endsWith('Panel')) {
            name = name.substring(0, name.length - 5);
        }
        return name;
    }

    /**
     * Returns the options for the property grid.
     * @returns Property grid options.
     */
    protected getPropertyGridOptions(): PropertyGridOptions {
        return {
            idPrefix: this.idPrefix,
            items: this.getPropertyItems(),
            mode: 1,
            localTextPrefix: 'Forms.' + this.getFormKey() + '.',
            // the editors of a dialog that defers its initialization may defer their initialization too, e.g. load their lookups
            deferInit: this.usesDeferredInit,
            // the one of the form class, if it has a LabelPlacementAttribute
            labelPlacement: this.propertyItemsData?.labelPlacement
        };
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

        if (this.getFormKey === PropertyDialog.prototype.getFormKey &&
            this.getPropertyItems !== PropertyDialog.prototype.getPropertyItems &&
            !canLoadScriptData('Form.' + formKey)) {
            return {
                items: this.getPropertyItems(),
                additionalItems: []
            }
        }

        if (formKey) {
            return getFormData(formKey);
        }

        return { items: [], additionalItems: [] };
    }

    /**
     * Asynchronously loads the property items data, which a dialog that defers its initialization uses. A subclass that
     * gives its items by overriding only the sync {@link getPropertyItemsData}, or {@link getPropertyItems} without a
     * script to load, gets them here too, as the sync loader would.
     * @returns A promise resolving to the property items data.
     */
    protected async getPropertyItemsDataAsync(): Promise<PropertyItemsData> {
        if (this.getPropertyItemsData !== PropertyDialog.prototype.getPropertyItemsData &&
            this.getPropertyItemsDataAsync === PropertyDialog.prototype.getPropertyItemsDataAsync)
            return this.getPropertyItemsData();

        const formKey = this.getFormKey();
        if (this.getFormKey === PropertyDialog.prototype.getFormKey &&
            this.getPropertyItems !== PropertyDialog.prototype.getPropertyItems &&
            !canLoadScriptData('Form.' + formKey))
            return { items: this.getPropertyItems(), additionalItems: [] };

        if (formKey) {
            return await getFormDataAsync(formKey);
        }

        return { items: [], additionalItems: [] };
    }

    /**
     * Returns the entity populated from the property grid.
     * @returns The saved entity.
     */
    protected getSaveEntity(): TItem {
        const entity = new Object();
        if (this.propertyGrid) {
            this.propertyGrid.save(entity);
        }
        return entity as TItem;
    }

    /**
     * Loads an empty entity into the property grid.
     */
    protected loadInitialEntity(): void {
        this.propertyGrid && this.propertyGrid.load(new Object());
    }

    /**
     * Returns the current entity.
     * @returns The entity.
     */
    get entity() {
        return this._entity;
    }

    /** Sets the current entity. */
    protected set entity(value: TItem) {
        this._entity = (value ?? new Object()) as any;
    }

    /**
     * Returns the current entity id.
     * @returns The entity id.
     */
    get entityId() {
        return this._entityId;
    }

    /** Sets the current entity id. */
    protected set entityId(value: any) {
        this._entityId = value;
    }

    /**
     * Validates the form before saving.
     * @returns True when the form is valid.
     */
    protected validateBeforeSave(): boolean {
        return this.validator.form();
    }

    /**
     * Hook for subclasses to update the dialog title.
     */
    protected updateTitle() {
    }

    declare protected propertyGrid: PropertyGrid;

    /**
     * Renders the dialog contents with a form and property grid.
     * @returns The rendered content.
     */
    protected override renderContents(): any {
        if (this.legacyTemplateRender())
            return void 0;

        const id = this.useIdPrefix();
        return (
            <div class="s-Form">
                <form id={id.Form} action="">
                    <div id={id.PropertyGrid}></div>
                </form>
            </div>);
    }
}