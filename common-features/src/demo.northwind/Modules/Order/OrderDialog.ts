import { EntityDialog, LazyLoadInclude } from "@serenity-is/corelib";
import { ReportHelper } from "@serenity-is/extensions";
import { OrderForm, OrderRow, OrderService } from "../ServerTypes/Demo";
import { nsDemoNorthwind } from "../ServerTypes/Namespaces";
import "./OrderDialog.css";

export class OrderDialog<P = {}> extends EntityDialog<OrderRow, P> implements LazyLoadInclude<"NorthwindDialogs"> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoNorthwind);

    protected override getFormKey() { return OrderForm.formKey; }
    protected override getRowDefinition() { return OrderRow; }
    protected override getService() { return OrderService.baseUrl; }

    protected form = new OrderForm(this);

    protected override getDialogOptions() {
        const opt = super.getDialogOptions();
        // an extra large modal, 1140px wide instead of 800px, so that the columns of the order details fit
        opt.size = "xl";
        return opt;
    }

    protected override getToolbarButtons() {
        const buttons = super.getToolbarButtons();

        buttons.push({
            ...ReportHelper.createToolButton({
                title: 'Invoice',
                cssClass: 'export-pdf-button',
                reportKey: 'Northwind.OrderDetail',
                getParams: () => ({
                    OrderID: this.entityId
                })
            }),
            action: 'invoice',
            // an order that is not saved yet has no invoice
            visible: () => this.isEditMode()
        });

        return buttons;
    }

    protected override afterLoadEntity() {
        super.afterLoadEntity();
        this.form.DetailList.orderId = this.entityId;
    }
}