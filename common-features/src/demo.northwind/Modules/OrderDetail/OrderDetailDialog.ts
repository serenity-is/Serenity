import { toId } from "@serenity-is/corelib";
import { GridEditorDialog } from "@serenity-is/extensions";
import { OrderDetailForm, OrderDetailRow, OrderDetailService, ProductRow } from "../ServerTypes/Demo";
import { nsDemoNorthwind } from "../ServerTypes/Namespaces";
import "./OrderDetailDialog.css";

export class OrderDetailDialog extends GridEditorDialog<OrderDetailRow> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoNorthwind);
    
    protected override getFormKey() { return OrderDetailForm.formKey; }
    protected override getRowDefinition() { return OrderDetailRow; }
    protected override getService() { return OrderDetailService.baseUrl; }

    declare protected form: OrderDetailForm;

    protected override async deferredInit() {
        await super.deferredInit();

        this.form = new OrderDetailForm(this);

        this.form.ProductID.changeSelect2(async e => {
            const productID = toId(this.form.ProductID.value);
            if (productID != null) {
                this.form.UnitPrice.value = (await ProductRow.getLookupAsync()).itemById[productID].UnitPrice;
            }
        });
    }
}
