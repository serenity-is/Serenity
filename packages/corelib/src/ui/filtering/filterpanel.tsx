import { bindThis } from "@serenity-is/domwise";
import { FilterPanelTexts, Fluent, PropertyItem, localText, nsSerenity, nowOrThen } from "../../base";
import { Combobox } from "../editors/combobox";
import { ComboboxEditor } from "../editors/comboboxeditor";
import { ReflectionOptionsSetter } from "../widgets/reflectionoptionssetter";
import { WidgetProps, getWidgetFrom } from "../widgets/widget";
import { FilteringTypeRegistry } from "./filteringtyperegistry";
import { FilterLine } from "./filterline";
import { FilterOperator } from "./filteroperator";
import { FilterWidgetBase } from "./filterwidgetbase";
import { IFiltering } from "./ifiltering";
import { Attributes } from "../../types/attributes";

/**
 * Options for the {@link FilterFieldSelect}.
 */
export interface FilterFieldSelectOptions {
    /** The fields to display in the select. */
    fields: PropertyItem[];
}

/**
 * A combobox that lets the user select a filter field.
 * @typeParam P - Widget props type.
 */
export class FilterFieldSelect<P extends FilterFieldSelectOptions = FilterFieldSelectOptions> extends ComboboxEditor<P, PropertyItem> {
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity);

    /**
     * Creates a filter field select.
     * @param props - Widget props.
     */
    constructor(props: WidgetProps<P>) {
        super(props);

        for (const field of this.options.fields) {
            this.addOption(field.name, localText(field.title, field.title ?? field.name), field);
        }
    }

    /**
     * Returns the empty item text.
     * @returns The empty item text.
     */
    override emptyItemText() {
        if (!this.value) {
            return FilterPanelTexts.SelectField;
        }

        return null;
    }

    /**
     * Returns the combobox options.
     * @returns Combobox options.
     */
    override getComboboxOptions() {
        const opt = super.getComboboxOptions();
        opt.allowClear = false;
        return opt;
    }
}

/**
 * A combobox that lets the user select a filter operator.
 */
export class FilterOperatorSelect extends ComboboxEditor<any, FilterOperator> {
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity);

    /**
     * Creates a filter operator select.
     * @param props - Widget props including the source operators.
     */
    constructor(props: WidgetProps<{ source: FilterOperator[] }>) {
        super(props);

        for (const op of this.options.source) {
            const title = op.title ?? (FilterPanelTexts.OperatorNames.asTry() as any)[op.key] ?? op.key;
            this.addOption(op.key, title, op);
        }

        if (this.options.source.length && this.options.source[0])
            this.value = this.options.source[0].key;
    }

    /**
     * Returns the empty item text.
     * @returns Null.
     */
    override emptyItemText(): string {
        return null;
    }

    /**
     * Returns the combobox options.
     * @returns Combobox options.
     */
    override getComboboxOptions() {
        const opt = super.getComboboxOptions();
        opt.allowClear = false;
        return opt;
    }
}

/**
 * A panel for building filter criteria with multiple filter lines.
 * @typeParam P - Widget props type.
 */
export class FilterPanel<P = {}> extends FilterWidgetBase<P> {
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity, [Attributes.deferInit("optional")]);

    declare private rowsDiv: HTMLElement;
    declare private resetButton: HTMLButtonElement;
    declare private searchButton: HTMLButtonElement;

    /**
     * Creates a filter panel.
     * @param props - Widget props.
     */
    constructor(props: WidgetProps<P>) {
        super(props);

        this.domNode.classList.add("s-FilterPanel")
        if (!this.usesDeferredInit)
            this.#sharedInit();
    }

    /**
     * Initializes a panel that defers its initialization (see Widget.isDeferredInit): its contents, and then what the
     * constructor does for the others.
     */
    protected override deferredInit(): void | PromiseLike<void> {
        return nowOrThen(super.deferredInit(), () => this.domNode ? this.#sharedInit() : undefined);
    }

    /**
     * The initialization that the constructor does, or {@link deferredInit} for a panel that defers it, which needs
     * the contents: the rows and the buttons. It is private, so that a subclass can't override it, which would run in the constructor of this class,
     * before the subclass's own fields are initialized.
     */
    #sharedInit(): void {
        this.rowsDiv = this.findById('Rows');
        this.updateButtons();
    }

    declare private _showInitialLine: boolean;

    /**
     * Whether an initial empty line is shown.
     * @returns True when shown.
     */
    get showInitialLine() {
        return this._showInitialLine;
    }

    /** Sets whether an initial empty line is shown. */
    set showInitialLine(value: boolean) {
        if (this._showInitialLine !== value) {
            this._showInitialLine = value;
            if (this.showInitialLine && !this.rowsDiv.lastElementChild) {
                this.addEmptyRow(false);
            }
        }
    }

    /**
     * Updates the rows when the filter store changes.
     */
    protected override filterStoreChanged() {
        super.filterStoreChanged();
        this.updateRowsFromStore();
    }

    /**
     * Rebuilds the filter rows from the store.
     */
    updateRowsFromStore() {
        Fluent(this.rowsDiv).empty();

        const items = this.get_store().get_items();
        const fields = this.get_store().get_fieldByName();
        for (const item of items) {
            // e.g. a field that was removed after the filter was saved
            if (!fields[item.field])
                continue;

            this.addEmptyRow(false);

            const rowDiv = this.rowsDiv.lastElementChild as HTMLElement;

            const divl = rowDiv.querySelector("div.l");
            divl.querySelector('.leftparen').classList.toggle('active', !!item.leftParen);
            divl.querySelector('.rightparen').classList.toggle('active', !!item.rightParen);
            const andor = divl.querySelector('.andor');
            andor.classList.toggle('or', !!item.isOr);
            andor.textContent = localText((!!item.isOr ? 'Controls.FilterPanel.Or' :
                'Controls.FilterPanel.And'));

            const fieldSelect = getWidgetFrom(rowDiv.querySelector('div.f input.field-select'), FilterFieldSelect);

            fieldSelect.value = item.field;
            this.rowFieldChange(rowDiv);
            const operatorSelect = getWidgetFrom(rowDiv.querySelector(':scope div.o > input.op-select'), FilterOperatorSelect);

            operatorSelect.set_value(item.operator);
            this.rowOperatorChange(rowDiv);

            const filtering = this.getFilteringFor(rowDiv);
            if (filtering != null) {
                filtering.set_operator({ key: item.operator });
                filtering.loadState(item.state);
                (rowDiv as any).__StoredLine = item;
            }
        }

        if (this.showInitialLine && !this.rowsDiv.childElementCount) {
            this.addEmptyRow(false);
        }

        this.updateParens();
    }

    declare private _showSearchButton: boolean;

    /**
     * Whether the search button is shown.
     * @returns True when shown.
     */
    get showSearchButton(): boolean {
        return this._showSearchButton;
    }

    /** Sets whether the search button is shown. */
    set showSearchButton(value: boolean) {
        if (this._showSearchButton !== value) {
            this._showSearchButton = value;
            this.updateButtons();
        }
    }

    /** Whether the store is updated when the panel is reset. */
    declare updateStoreOnReset: boolean;

    /**
     * Renders the filter panel contents.
     * @returns The rendered content.
     */
    protected override renderContents(): any {
        const id = this.useIdPrefix();
        return (<>
            <div id={id.Rows} class="filter-lines" />
            <div id={id.Buttons} class="buttons">
                <button id={id.AddButton} type="button" class="btn btn-primary add" onClick={e => this.addButtonClick(e)}>
                    {FilterPanelTexts.AddFilter}
                </button>
                <button id={id.SearchButton} type="button" class="btn btn-success search" onClick={e => this.searchButtonClick(e)} ref={el => this.searchButton = el}>
                    {FilterPanelTexts.SearchButton}</button>
                <button id={id.ResetButton} type="button" class="btn btn-danger reset" onClick={e => this.resetButtonClick(e)} ref={el => this.resetButton = el}>
                    {FilterPanelTexts.ResetButton}
                </button>
            </div>
            <div style={{ clear: "both" }} />
        </>);
    }

    /**
     * Handles the search button click.
     * @param e - The click event.
     */
    protected searchButtonClick(e: Event) {
        e.preventDefault();
        this.search();
    }

    /**
     * Whether the panel has validation errors.
     * @returns True when errors exist.
     */
    get hasErrors(): boolean {
        return !!this.rowsDiv.querySelector("div.v > span.error");
    }

    // for compat
    /**
     * Whether the panel has validation errors.
     * @returns True when errors exist.
     */
    protected get_hasErrors(): boolean {
        return this.hasErrors;
    }

    /**
     * Builds filter lines from the current rows and updates the store.
     */
    search() {
        this.rowsDiv.querySelectorAll("div.v > span.error").forEach(x => x.remove());

        const filterLines = [];
        let errorText = null;
        let row: HTMLElement;
        for (let i = 0; i < this.rowsDiv.children.length; i++) {
            row = this.rowsDiv.children[i] as HTMLElement;
            const filtering = this.getFilteringFor(row);
            if (filtering == null) {
                continue;
            }

            const field = this.getFieldFor(row);
            const op = getWidgetFrom(row.querySelector('div.o input.op-select'), FilterOperatorSelect).value;

            if (op == null || op.length === 0) {
                errorText = FilterPanelTexts.InvalidOperator;
                break;
            }

            const line: FilterLine = {};
            line.field = field.name;
            line.operator = op;
            const divL = row.querySelector("div.l");
            line.isOr = !!divL.querySelector('a.andor.or');
            line.leftParen = !!row.querySelector('div.l a.leftparen.active');
            line.rightParen = !!row.querySelector('div.l a.rightparen.active');
            filtering.set_operator({ key: op });
            let criteria;
            try {
                criteria = filtering.getCriteria();
            }
            catch (ex) {
                errorText = ex.message ?? ex.toString();
                break;
            }
            line.criteria = criteria.criteria;
            line.state = filtering.saveState();
            line.displayText = criteria.displayText;
            // a lookup that is still loading has no text for its value yet, which is known if the line is not changed
            const editor = (filtering as any).editor;
            const stored = (row as any).__StoredLine as FilterLine;
            if (editor && "text" in editor && !editor.text && stored?.displayText && stored.field === line.field &&
                stored.operator === line.operator && JSON.stringify(stored.state) === JSON.stringify(line.state))
                line.displayText = stored.displayText;
            filterLines.push(line);
        }

        // if an error occurred, display it, otherwise set current filters
        if (errorText != null) {
            row.querySelector<HTMLElement>('div.v').appendChild(<span class="error" title={errorText} />)
            row.querySelector<HTMLElement>('div.v input')?.focus();
            return;
        }

        const items = this.get_store().get_items();
        items.length = 0;
        items.push.apply(items, filterLines);
        this.get_store().raiseChanged();
    }

    /**
     * Handles the add-button click.
     * @param e - The click event.
     */
    protected addButtonClick(e: Event) {
        this.addEmptyRow(true);
        e.preventDefault();
    }

    /**
     * Handles the reset-button click.
     * @param e - The click event.
     */
    protected resetButtonClick(e: Event) {
        e.preventDefault();

        if (this.updateStoreOnReset) {
            if (this.get_store().get_items().length > 0) {
                this.get_store().get_items().length = 0;
                this.get_store().raiseChanged();
            }
        }

        Fluent(this.rowsDiv).empty();
        this.updateButtons();
        if (this.showInitialLine) {
            this.addEmptyRow(false);
        }
    }

    /**
     * Finds an empty row, if any.
     * @returns The empty row element, or null.
     */
    protected findEmptyRow(): HTMLElement {
        let result: HTMLElement = null;

        Array.from(this.rowsDiv.children).forEach(function (row: HTMLElement) {
            const fieldInput = row.querySelector<HTMLInputElement>('div.f input.field-select');
            if (!fieldInput)
                return;
            const val = fieldInput.value;
            if (!val) {
                result = row;
                return false;
            }
        });

        return result;
    }

    /**
     * Adds an empty filter row.
     * @param popupField - Whether to open the field dropdown.
     * @returns The new row element.
     */
    protected addEmptyRow(popupField: boolean): HTMLElement {
        const emptyRow = this.findEmptyRow();

        if (emptyRow != null) {
            const fieldSelect = emptyRow.querySelector<HTMLInputElement>('input.field-select');
            fieldSelect?.focus();
            popupField && Combobox.getInstance(fieldSelect)?.openDropdown();
            return emptyRow;
        }

        const boundThis = bindThis(this);
        const isLastRowOr = !!this.rowsDiv.lastElementChild?.querySelector('a.andor.or');
        const fieldSelect = <input class="field-select" type="hidden" /> as HTMLInputElement;
        const row = this.rowsDiv.appendChild(
            <div class="filter-line">
                <a class="delete" href="#" title={FilterPanelTexts.RemoveField}
                    onClick={boundThis.deleteRowClick}><span></span></a>
                <div class="l" hidden>
                    <a class="rightparen" href="#" onClick={boundThis.leftRightParenClick}>)</a>
                    <a class={["andor", isLastRowOr && "or"]} href="#"
                        title={FilterPanelTexts.ChangeAndOr} onClick={boundThis.andOrClick}>
                        {FilterPanelTexts[(isLastRowOr ? 'Or' : 'And')]}
                    </a>
                    <a class="leftparen" href="#" onClick={boundThis.leftRightParenClick}>(</a>
                </div>
                <div class="f">
                    {fieldSelect}
                </div>
                <div class="o"></div>
                <div class="v"></div>
            </div>) as HTMLElement;
        new FilterFieldSelect({ element: fieldSelect, fields: this.get_store().get_fields() }).changeSelect2(bindThis(this).onRowFieldChange);
        this.updateButtons();
        fieldSelect.focus();
        popupField && Combobox.getInstance(fieldSelect)?.openDropdown();
        return row;
    }

    /**
     * Handles the field change event.
     * @param e - The change event.
     */
    protected onRowFieldChange(e: Event) {
        const row = (e.target as HTMLElement).closest('div.filter-line');
        this.rowFieldChange(row as any);
        row.querySelector<HTMLInputElement>('div.o input.op-select')?.focus();
    }

    /**
     * Handles a field change for a row.
     * @param row - The row element.
     */
    protected rowFieldChange(row: HTMLElement) {
        delete (row as any).__Filtering;
        this.removeFiltering(row);
        this.populateOperatorList(row);
        this.rowOperatorChange(row);
        this.updateParens();
        this.updateButtons();
    }

    /**
     * Removes the filtering handler from a row.
     * @param row - The row element.
     */
    protected removeFiltering(row: HTMLElement): void {
        delete (row as any).__Filtering;
        delete (row as any).__FilteringField;
    }

    /**
     * Populates the operator list for a row.
     * @param row - The row element.
     */
    protected populateOperatorList(row: HTMLElement): void {
        const opDiv = row.querySelector<HTMLElement>('div.o');
        Fluent(opDiv).empty();

        const filtering = this.getFilteringFor(row);
        if (filtering == null)
            return;

        const hidden = opDiv.appendChild(<input type="hidden" class="op-select" /> as HTMLInputElement);

        const operators = filtering.getOperators();
        const opSelect = new FilterOperatorSelect({ element: hidden, source: operators });
        opSelect.changeSelect2(bindThis(this).onRowOperatorChange);
    }

    /**
     * Returns the field for a row.
     * @param row - The row element.
     * @returns The field, or null.
     */
    protected getFieldFor(row: HTMLElement) {
        if (!row) {
            return null;
        }
        const select = getWidgetFrom(row.querySelector('div.f input.field-select'), FilterFieldSelect);

        if (!select || !select.value) {
            return null;
        }

        return this.get_store().get_fieldByName()[select.get_value()];
    }

    /**
     * Returns the filtering handler for a row.
     * @param row - The row element.
     * @returns The filtering handler, or null.
     */
    protected getFilteringFor(row: HTMLElement): IFiltering {
        const field = this.getFieldFor(row);

        if (field == null)
            return null;

        let filtering = (row as any).__Filtering as IFiltering;

        if (filtering != null)
            return filtering;

        const filteringType = FilteringTypeRegistry.get(
            (field.filteringType ?? 'String'));

        const editorDiv = row.querySelector<HTMLElement>('div.v');
        filtering = new (filteringType as any)(field.filteringParams ?? {}) as IFiltering;
        ReflectionOptionsSetter.set(filtering, field.filteringParams);
        filtering.set_container(editorDiv);
        filtering.set_field(field);
        (row as any).__Filtering = filtering;
        return filtering;
    }

    /**
     * Handles the operator change event.
     * @param e - The change event.
     */
    protected onRowOperatorChange(e: Event) {
        const row = (e.target as HTMLElement).closest('div.filter-line');
        this.rowOperatorChange(row as any);
        row.querySelectorAll<HTMLElement>('div.v input, div.v textarea, div.v select').forEach(el => {
            if (Fluent.isVisibleLike(el)) {
                try { el.focus(); } catch { }
            }
            return false;
        });
    }

    /**
     * Handles an operator change for a row.
     * @param row - The row element.
     */
    protected rowOperatorChange(row: HTMLElement): void {

        if (!row) {
            return;
        }

        const editorDiv = row.querySelector<HTMLElement>('div.v');
        Fluent(editorDiv).empty();
        const filtering = this.getFilteringFor(row);
        if (filtering == null)
            return;

        const operatorSelect = getWidgetFrom(row.querySelector('div.o input.op-select'), FilterOperatorSelect);

        if (!operatorSelect.get_value())
            return;

        const ops = filtering.getOperators().filter(function (x) {
            return x.key === operatorSelect.value;
        });

        const op = ((ops.length > 0) ? ops[0] : null);
        if (op == null)
            return;

        filtering.set_operator(op);
        filtering.createEditor();
    }

    /**
     * Handles the delete-row click.
     * @param e - The click event.
     */
    protected deleteRowClick(e: Event): void {
        e.preventDefault();
        const row = (e.target as HTMLElement).closest('div.filter-line');
        Fluent(row).remove();

        if (!this.rowsDiv.childElementCount) {
            // a panel that waits for a button, e.g. the OK button of the filter dialog, applies it then
            if (this.updateStoreOnReset !== false)
                this.search();
            else if (this.showInitialLine)
                this.addEmptyRow(false);
        }

        this.updateParens();
        this.updateButtons();
    }

    /**
     * Updates the visibility of the search and reset buttons.
     */
    protected updateButtons(): void {
        Fluent.toggle(this.searchButton, this.rowsDiv.childElementCount >= 1 && this.showSearchButton);
        Fluent.toggle(this.resetButton, this.rowsDiv.childElementCount >= 1);
    }

    /**
     * Handles the and/or toggle click.
     * @param e - The click event.
     */
    protected andOrClick(e: Event): void {
        e.preventDefault();
        const andor = e.target as HTMLElement;
        andor.classList.toggle('or');
        andor.textContent = FilterPanelTexts[(andor.classList.contains('or') ? 'Or' : 'And')];
    }

    /**
     * Handles the left/right parenthesis click.
     * @param e - The click event.
     */
    protected leftRightParenClick(e: Event): void {
        e.preventDefault();
        (e.target as HTMLElement).classList.toggle('active');
        this.updateParens();
    }

    /**
     * Updates the parenthesis indicators for all rows.
     */
    protected updateParens() {
        const rows = Array.from(this.rowsDiv.children)
        let inParen = false;
        rows.forEach((row: HTMLElement, index) => {

            row.classList.remove('paren-start');
            row.classList.remove('paren-end');
            const divL = row.querySelector<HTMLElement>('div.l');
            if (!divL)
                return;
            divL.hidden = ((rows.length === 1) ? true : false);
            if (index === 0)
                divL.querySelectorAll<HTMLElement>('a.rightparen, a.andor').forEach(el => el.hidden = true);
            else {
                divL.hidden = false;
                divL.querySelectorAll<HTMLElement>('a.lefparen, a.andor').forEach(el => el.hidden = false);
            }

            const lp = divL.querySelector('a.leftparen');
            const rp = divL.querySelector('a.rightparen');
            if (rp.classList.contains('active') && inParen) {
                inParen = false;
                if (index > 0) {
                    rows[index - 1].classList.add('paren-end');
                }
            }
            if (lp.classList.contains('active')) {
                inParen = true;
                if (index > 0) {
                    rows[index - 1].classList.add('paren-start');
                }
            }
        });
    }
}