import { PropertyItem, type PropertyItemsData, getFormScript, getInstanceType, getTypeFullName, nsSerenity, nowOrThen, peekScriptData } from "../../base";
import { canLoadScriptData, getForm } from "../../compat";
import { BasePanel } from "./basepanel";
import { EditorUtils } from "../editors/editorutils";
import { PropertyGrid, PropertyGridMode, PropertyGridOptions } from "./propertygrid";
import { WidgetProps } from "./widget";
import { Attributes } from "../../types/attributes";

/** Gets the values of the editors of a grid that are created and initialized already, by their items. */
function getEditorValues(grid: PropertyGrid): Map<string, any> {
    const values = new Map<string, any>();
    for (const { propertyItem: item, editorWidget: editor } of grid["fieldElements"] ?? []) {
        const target: any = {};
        if (editor?.["initialized"]) {
            EditorUtils.saveValue(editor, item, target);
            values.set(item.name, target);
        }
    }
    return values;
}

/**
 * The values that are set in the editors of a grid whose record is not loaded yet: the ones that are not what the editor had at the
 * start, or for an editor that is created later, the ones that are not empty. A false is what a check box has without a value.
 */
function getEditedValues(grid: PropertyGrid, start: Map<string, any>): any {
    const values: any = {};
    for (const [name, target] of getEditorValues(grid))
        for (const key of Object.keys(target)) {
            const value = target[key];
            if (start.has(name) ? JSON.stringify(value) !== JSON.stringify(start.get(name)[key]) : value != null && value !== "" && value !== false)
                values[key] = value;
        }
    return values;
}

/**
 * A panel that hosts a {@link PropertyGrid} for editing an entity, providing
 * load/save of the entity and its id, and deriving form options from the
 * panel's type name.
 * @typeParam TItem - The entity type edited by the panel.
 * @typeParam P - Widget props type.
 */
export class PropertyPanel<TItem, P> extends BasePanel<P> {
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity, [Attributes.deferInit("optional")]);

    declare private _entity: TItem;
    declare private _entityId: any;

    /** What the page set in the editors before the initial entity is loaded, if any. */
    #initialValues: any;

    /**
     * Creates a property panel, initializing the property grid and loading the
     * initial (empty) entity.
     * @param props - Widget props forwarded to {@link BasePanel}.
     */
    constructor(props: WidgetProps<P>) {
        super(props);

        if (!this.usesDeferredInit)
            this.#sharedInit();
    }

    /**
     * Initializes a panel that defers its initialization (see Widget.isDeferredInit): what the base panel does, its form
     * loaded asynchronously unless it is loaded already, and then what the constructor does for the others.
     */
    protected override deferredInit(): void | PromiseLike<void> {
        return nowOrThen(super.deferredInit(), () => nowOrThen(this.#loadForm(), () => this.domNode ? this.#sharedInit() : undefined));
    }

    /**
     * Loads the form of a panel that defers its initialization asynchronously, unless it is loaded already, so that
     * {@link getPropertyItems}, which reads it synchronously, finds it loaded and doesn't block. A panel whose
     * getPropertyItems gives its own items loads it only when the form is registered, as it may not have one.
     */
    #loadForm(): void | Promise<unknown> {
        const formKey = this.getFormKey();
        const name = "Form." + formKey;
        if (!formKey || peekScriptData(name) != null)
            return;
        if (this.getPropertyItems !== PropertyPanel.prototype.getPropertyItems && !canLoadScriptData(name))
            return;
        return getFormScript(formKey);
    }

    /**
     * The initialization that the constructor does, or {@link deferredInit} for a panel that defers it: the property
     * grid and the initial entity. It is private, so that a subclass can't override it, which would run in the constructor of this class,
     * before the subclass's own fields are initialized.
     */
    #sharedInit(): void | PromiseLike<void> {
        this.initPropertyGrid();

        // the editors of a panel that defers its initialization may load, e.g. their lookups, before they get their values
        const editorsLoading = this.usesDeferredInit ? this.propertyGrid?.getEditorsLoading() : null;
        if (editorsLoading) {
            // the page may give them their values before that
            const grid = this.propertyGrid;
            const start = getEditorValues(grid);
            let loaded = false;
            grid.load = source => {
                loaded = true;
                PropertyGrid.prototype.load.call(grid, source);
            };
            return editorsLoading.then(() => {
                delete grid.load;
                if (loaded || !this.domNode)
                    return;
                this.#initialValues = getEditedValues(grid, start);
                this.loadInitialEntity();
                this.#initialValues = null;
            });
        }

        this.loadInitialEntity();
    }

    /**
     * Destroys the property grid and validator, then delegates to the base destroy.
     */
    override destroy() {
        if (this.propertyGrid) {
            this.propertyGrid.destroy();
            this.propertyGrid = null;
        }
        if (this.validator) {
            this.validator?.destroy?.();
            this.byId('Form').remove();
            this.validator = null;
        }
        super.destroy();
    }

    /**
     * Initializes the property grid from the `PropertyGrid` div, if present.
     */
    protected initPropertyGrid() {
        const pgDiv = this.findById('PropertyGrid');
        if (!pgDiv)
            return;
        const pgOptions = this.getPropertyGridOptions();
        this.propertyGrid = (new PropertyGrid({ element: pgDiv, ...pgOptions })).init();
    }

    /**
     * Loads an empty entity into the property grid.
     */
    protected loadInitialEntity(): void {
        if (this.propertyGrid) {
            this.propertyGrid.load(this.#initialValues ?? new Object());
        }
    }

    /**
     * Returns the form key derived from the panel's type name, used to look up
     * the form definition and local text prefix.
     * @returns The form key (e.g. "MyPanel" for "MyModule.MyPanel").
     */
    protected getFormKey(): string {
        let name = getTypeFullName(getInstanceType(this));
        const px = name.indexOf('.');
        if (px >= 0) {
            name = name.substring(px + 1);
        }

        if (name.endsWith('Panel'))
            name = name.substring(0, name.length - 5);

        return name;
    }

    /**
     * Returns the options used to configure the property grid.
     * @returns The property grid options.
     */
    protected getPropertyGridOptions(): PropertyGridOptions {
        const items = this.getPropertyItems();
        const formKey = this.getFormKey();
        return {
            idPrefix: this.idPrefix,
            items,
            mode: PropertyGridMode.insert,
            localTextPrefix: 'Forms.' + formKey + '.',
            // the editors of a panel that defers its initialization may defer their initialization too, e.g. load their lookups
            deferInit: this.usesDeferredInit,
            // the one of the form class, if it has a LabelPlacementAttribute
            labelPlacement: formKey ? (peekScriptData("Form." + formKey) as PropertyItemsData)?.labelPlacement : undefined
        };
    }

    /**
     * Returns the property items for the panel's form.
     * @returns The property items to render.
     */
    protected getPropertyItems(): PropertyItem[] {
        const formKey = this.getFormKey();
        return getForm(formKey);
    }

    /**
     * Saves the current editor values into a new entity object.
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
     * Gets the entity currently loaded in the panel.
     */
    public get entity(): TItem {
        return this._entity;
    }

    /**
     * Gets the id of the entity currently loaded in the panel.
     */
    public get entityId(): any {
        return this._entityId;
    }

    /**
     * Sets the entity loaded in the panel.
     * @param value - The entity to set; null is replaced with an empty object.
     */
    protected set entity(value: TItem) {
        this._entity = value ?? new Object() as any;
    }

    /**
     * Sets the id of the entity loaded in the panel.
     * @param value - The entity id to set.
     */
    protected set entityId(value: any) {
        this._entityId = value;
    }

    /**
     * Validates the form before saving.
     * @returns True if the form is valid.
     */
    protected validateBeforeSave(): boolean {
        return this.validator.form();
    }

    /** The property grid hosted by this panel. */
    declare protected propertyGrid: PropertyGrid;
}