import { Attributes, ComboboxEditor, Lookup, LookupEditorBase, LookupEditorOptions, formatNumber, toId, tryGetWidget, CommonActionKeys } from "@serenity-is/corelib";
import { OrderDetailRow, ProductRow } from "@serenity-is/demo.northwind";
import { GridEditorDialog } from "@serenity-is/extensions";
import { ChangingLookupTextForm } from "../../../ServerTypes/Demo";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";
import { SampleInfo } from "../../../sample-info";

export default async function pageInit() {
    const dlg = await new ChangingLookupTextDialog({}).initAsync();
    dlg.loadNewAndOpenDialog();
    tryGetWidget(dlg.domNode.querySelector(".field.ProductID .editor"), ComboboxEditor)?.openDropdown();

    return <SampleInfo sources={["ChangingLookupTextForm.cs"]}>
        <p>A lookup editor shows the name of the records. This one derives from it and overrides <em>getItemText</em>, to add
            the price, the stock and the supplier of the products.</p>
    </SampleInfo>
}

/**
 * Our custom product editor type
 */
export class ChangingLookupTextEditor extends LookupEditorBase<LookupEditorOptions, ProductRow> {
    static override[Symbol.typeInfo] = this.registerEditor(nsDemoBasicSamples);

    protected override getLookupKey() {
        return ProductRow.lookupKey;
    }

    protected override getItemText(item: ProductRow, lookup: Lookup<ProductRow>) {
        return super.getItemText(item, lookup) +
            ' (' +
            '$' + formatNumber(item.UnitPrice, '#,##0.00') +
            ', ' + (item.UnitsInStock > 0 ? (item.UnitsInStock + ' in stock') : 'out of stock') +
            ', ' + (item.SupplierCompanyName || 'Unknown') +
            ')';
    }
}

export class ChangingLookupTextDialog<P = {}> extends GridEditorDialog<OrderDetailRow, P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples, [Attributes.staticPanel]);

    protected override getFormKey() { return ChangingLookupTextForm.formKey; }
    protected override getLocalTextPrefix() { return OrderDetailRow.localTextPrefix; }

    declare protected form: ChangingLookupTextForm;

    protected override async deferredInit() {
        await super.deferredInit();

        this.form = new ChangingLookupTextForm(this);

        this.form.ProductID.changeSelect2(async e => {
            const productID = toId(this.form.ProductID.value);
            if (productID != null) {
                this.form.UnitPrice.value = (await ProductRow.getLookupAsync()).itemById[productID].UnitPrice;
            }
        });

        this.form.Discount.addValidationRule(this.uniqueName, e => {
            const price = this.form.UnitPrice.value;
            const quantity = this.form.Quantity.value;
            const discount = this.form.Discount.value;
            if (price != null && quantity != null && discount != null &&
                discount > 0 && discount >= price * quantity) {
                return "Discount can't be higher than total price!";
            }
        });
    }

    // the form is only for trying the editor, so leaving the page doesn't ask about the changes in it
    protected override useUnsavedChangesGuard() { return false; }

    protected override updateInterface() {
        super.updateInterface();
        this.toolbar.setActionHidden(CommonActionKeys.ApplyChanges, true);
        this.toolbar.setActionHidden(CommonActionKeys.SaveAndClose, true);
    }
}