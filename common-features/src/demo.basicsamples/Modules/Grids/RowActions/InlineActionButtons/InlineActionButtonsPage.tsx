import { EntityDialogTexts, EntityGrid, Fluent, confirmDialog, faIcon, gridPageInit } from "@serenity-is/corelib";
import { CustomerDialog, CustomerRow, CustomerService, OrderDialog } from "@serenity-is/demo.northwind";
import { Column } from "@serenity-is/sleekgrid";
import { SampleInfo } from "../../../sample-info";
import { InlineActionButtonsColumns } from "../../../ServerTypes/Demo";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";

export default () => {
    gridPageInit(InlineActionGrid);

    return <SampleInfo sources={["InlineActionButtonsColumns.cs"]}>
        <p>The first columns have buttons that delete the customer of their row, open it, or start a new order for it. The
            grid handles their clicks in <em>onClick</em>.</p>
    </SampleInfo>
}

const deleteRowAction = "delete-row";
const viewDetailsAction = "view-details";
const newOrderAction = "new-order";

export class InlineActionGrid<P = {}> extends EntityGrid<CustomerRow, P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override getColumnsKey() { return InlineActionButtonsColumns.columnsKey; }
    protected override getDialogType() { return CustomerDialog; }
    protected override getRowDefinition() { return CustomerRow; }
    protected override getService() { return CustomerService.baseUrl; }

    protected override createColumns() {
        const columns = super.createColumns();

        const inlineAction = (actionKey: string, hint, iconClass: string): Column => ({
            id: "inline_action_" + actionKey,
            name: '',
            width: 24,
            format: () => <a class="inline-action" data-action={actionKey} title={hint}><i class={iconClass}></i></a>,
            minWidth: 24,
            maxWidth: 24
        })

        columns.unshift(inlineAction(deleteRowAction, "Delete", faIcon("trash", "danger")));
        columns.splice(1, 0, inlineAction(viewDetailsAction, "View Details", faIcon("search")));
        columns.splice(2, 0, inlineAction(newOrderAction, "New Order", faIcon("cart-plus")));

        return columns;
    }

    protected override onClick(e: Event, row: number, cell: number) {
        super.onClick(e, row, cell);

        if (Fluent.isDefaultPrevented(e))
            return;

        const item = this.itemAt(row);
        const action = (e.target as HTMLElement).closest(".inline-action")?.getAttribute("data-action");
        if (action) {
            e.preventDefault();

            switch (action) {
                case deleteRowAction: {
                    confirmDialog(EntityDialogTexts.DeleteConfirmation, () => {
                        CustomerService.Delete({
                            EntityId: item.CustomerID,
                        }, _ => {
                            this.refresh();
                        });
                    }, { defaultButton: "no" });
                    break;
                }

                case viewDetailsAction: {
                    this.editItem(item.CustomerID);
                    break;
                }

                case newOrderAction: {
                    const dlg = new OrderDialog();
                    this.initDialog(dlg);
                    dlg.loadEntityAndOpenDialog({
                        CustomerID: item.CustomerID
                    });
                }
            }
        }
    }
}