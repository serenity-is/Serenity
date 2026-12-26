import { Attributes, DataChangeInfo, EditorUtils, EntityGrid, FormValidationTexts, Lookup, Widget, WidgetProps, deepClone, formatNumber, notifyError, parseDecimal, parseInteger, parseQueryString, serviceRequest, toId, CommonActionKeys } from "@serenity-is/corelib";
import { ExcelExportHelper, PdfExportHelper } from "@serenity-is/extensions";
import { Column, FormatterContext, FormatterResult, NonDataRow } from "@serenity-is/sleekgrid";
import { CategoryRow, ProductColumns, ProductRow, ProductService, SupplierRow } from "../ServerTypes/Demo";
import { nsDemoNorthwind } from "../ServerTypes/Namespaces";
import { ProductDialog } from "./ProductDialog";
import "./ProductGrid.css";

export class ProductGrid<P = {}> extends EntityGrid<ProductRow, P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoNorthwind, [Attributes.advancedFiltering]);
    protected override getColumnsKey() { return ProductColumns.columnsKey; }
    protected override getDialogType() { return ProductDialog as any; }
    protected override getRowDefinition() { return ProductRow; }
    protected override getService() { return ProductService.baseUrl; }

    private pendingChanges: Record<string, any> = {};

    protected override async deferredInit() {
        await super.deferredInit();
        this.slickContainer.on('change', 'input.edit, textarea.edit, select.edit', (e) => this.inputsChange(e as any));
    }

    protected override getButtons() {
        const buttons = super.getButtons();

        buttons.push(ExcelExportHelper.createToolButton({
            grid: this,
            service: ProductService.baseUrl + '/ListExcel',
            separator: true
        }));

        buttons.push(PdfExportHelper.createToolButton({
            grid: this,
            reportTitle: 'Product List',
            columnTitles: {
                'Discontinued': 'Dis.',
            },
            tableOptions: {
                columnStyles: {
                    ProductID: {
                        cellWidth: 25,
                        halign: 'right'
                    },
                    Discontinued: {
                        cellWidth: 25
                    }
                }
            }
        }));

        buttons.push({
            title: 'Save Changes',
            action: CommonActionKeys.ApplyChanges,
            cssClass: 'apply-changes-button',
            // until there is a change to save, see setSaveButtonState
            disabled: true,
            onClick: e => this.saveClick(),
            separator: true
        });

        return buttons;
    }

    protected override onViewProcessData(response) {
        // the changes that are not saved yet stay when the rows are sorted, filtered or paged, see getEffectiveValue
        this.setSaveButtonState();
        return super.onViewProcessData(response);
    }

    protected override initEntityDialog(itemType: string, dialog: Widget<any>) {
        super.initEntityDialog(itemType, dialog);
        // the changes of a product that is deleted in its dialog can't be saved anymore, and the ones of a product that is
        // saved there would replace what was just saved
        dialog.element.on("ondatachange", (e: any) => {
            const info: DataChangeInfo = e.operationType ? e : e.originalEvent;
            if (info?.operationType === "delete" || info?.operationType === "update") {
                delete this.pendingChanges[info.entityId];
                this.setSaveButtonState();
            }
        });
    }

    private numericInputFormatter(ctx: FormatterContext): FormatterResult {
        if ((ctx.item as NonDataRow).__nonDataRow || ctx.purpose === "header-filter")
            return ctx.escape(formatNumber(ctx.value, '#0.##'));

        let klass = 'edit numeric';
        const pending = this.pendingChanges[this.itemId(ctx.item)];
        pending && pending[ctx.column.field] !== undefined && (klass += ' dirty');
        const value = this.getEffectiveValue(ctx.item, ctx.column.field) as number;
        return <input type="text" class={klass} data-field={ctx.column.field} value={formatNumber(value, '0.##')} />;
    }

    private stringInputFormatter(ctx: FormatterContext<ProductRow>): FormatterResult {
        if ((ctx.item as NonDataRow).__nonDataRow || ctx.purpose === "header-filter")
            return ctx.escape();

        let klass = 'edit string';
        const pending = this.pendingChanges[this.itemId(ctx.item)];
        pending && pending[ctx.column.field] !== undefined && (klass += ' dirty');
        const value = this.getEffectiveValue(ctx.item, ctx.column.field) as string;

        return <input type='text' class={klass}
            data-field={ctx.column.field}
            value={value}
            maxlength={ctx.column.sourceItem.maxLength} />;
    }

    private selectFormatter(ctx: FormatterContext, idField: string, lookup: Lookup<any>) {
        if ((ctx.item as NonDataRow).__nonDataRow || ctx.purpose === "header-filter")
            return ctx.escape();

        let klass = 'edit';
        const pending = this.pendingChanges[this.itemId(ctx.item)];
        pending && pending[idField] !== undefined && (klass += ' dirty');

        const value = this.getEffectiveValue(ctx.item, idField) as string;
        const markup = <select class={klass} data-field={idField} style={{ width: '100%', maxWidth: '100%' }}>
            <option value=''>--</option>;
            {lookup.items.map(c => <option value={c[lookup.idField]} selected={c[lookup.idField] == value}>
                {c[lookup.textField]}
            </option>)}
        </select>;
        return markup;
    }

    private getEffectiveValue(item: ProductRow, field: string): any {
        const pending = this.pendingChanges[item.ProductID];
        if (pending && pending[field] !== undefined) {
            return pending[field];
        }
        return item[field];
    }

    protected override createColumns(): Column[] {
        const columns = new ProductColumns(super.createColumns());
        const num = (ctx: FormatterContext<ProductRow>) => this.numericInputFormatter(ctx);
        const str = (ctx: FormatterContext<ProductRow>) => this.stringInputFormatter(ctx);

        const fld = ProductRow.Fields;
        columns.QuantityPerUnit && (columns.QuantityPerUnit.format = str);
        columns.CategoryName && (columns.CategoryName.referencedFields = [fld.CategoryID]) &&
            (columns.CategoryName.format = ctx => this.selectFormatter(ctx, fld.CategoryID, (CategoryRow as any).getLookup()));

        columns.SupplierCompanyName && (columns.SupplierCompanyName.referencedFields = [fld.SupplierID]) &&
            (columns.SupplierCompanyName.format = ctx => this.selectFormatter(ctx, fld.SupplierID, (SupplierRow as any).getLookup()));

        columns.UnitPrice && (columns.UnitPrice.format = num);
        columns.UnitsInStock && (columns.UnitsInStock.format = num);
        columns.UnitsOnOrder && (columns.UnitsOnOrder.format = num);
        columns.ReorderLevel && (columns.ReorderLevel.format = num);

        return columns.valueOf();
    }

    private inputsChange(e: Event) {
        const cell = this.sleekGrid.getCellFromEvent(e);
        const item = this.itemAt(cell.row);
        const input = e.target as (HTMLInputElement | HTMLSelectElement);
        const field = input.getAttribute('data-field');
        const txt = input.value?.trim() || null;
        let pending = this.pendingChanges[item.ProductID];

        const effective = this.getEffectiveValue(item, field);
        let oldText: string;
        if (input.classList.contains("numeric"))
            oldText = formatNumber(effective, '0.##');
        else
            oldText = effective as string;

        let value: any;
        if (field === 'UnitPrice') {
            value = parseDecimal(txt ?? '');
            if (value == null || isNaN(value)) {
                notifyError(FormValidationTexts.Decimal, '', null);
                input.value = oldText;
                input.focus();
                return;
            }
        }
        else if (input.classList.contains("numeric")) {
            const i = parseInteger(txt ?? '');
            if (isNaN(i) || i > 32767 || i < 0) {
                notifyError(FormValidationTexts.Integer, '', null);
                input.value = oldText;
                input.focus();
                return;
            }
            value = i;
        }
        else if (input.tagName === 'SELECT')
            value = toId(input.value);
        else
            value = txt;

        if (!pending) {
            this.pendingChanges[item.ProductID] = pending = {};
        }

        pending[field] = value;
        item[field] = value;
        this.view.refresh();

        if (input.classList.contains("numeric"))
            value = formatNumber(value, '0.##');

        input.value = value;
        input.classList.add('dirty');

        this.setSaveButtonState();
    }

    private setSaveButtonState() {
        this.toolbar.setActionDisabled(CommonActionKeys.ApplyChanges, Object.keys(this.pendingChanges).length === 0);
    }

    private saveClick() {
        if (Object.keys(this.pendingChanges).length === 0) {
            return;
        }

        // this calls save service for all modified rows, one by one
        // you could write a batch update service
        const keys = Object.keys(this.pendingChanges);
        let current = -1;
        const self = this;

        (function saveNext() {
            if (++current >= keys.length) {
                self.refresh();
                return;
            }

            const key = keys[current];
            const entity = deepClone(self.pendingChanges[key]);
            entity.ProductID = key;
            serviceRequest(ProductService.Methods.Update, {
                EntityId: key,
                Entity: entity
            }, () => {
                delete self.pendingChanges[key];
                saveNext();
            });
        })();
    }

    protected override initialPopulate() {
        // a link can give the category, e.g. Northwind/Product?cat=3, like the ones of the dynamic navigation sample do. it is
        // set just before the rows are loaded, as the saved filters of the user, which are restored by now, would replace it
        const category = parseQueryString()["cat"];
        const filter = category && this.tryFindQuickFilter(Widget, ProductRow.Fields.CategoryID);
        filter && EditorUtils.setValue(filter, category);

        super.initialPopulate();
    }
}
