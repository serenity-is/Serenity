import { DialogAddons, EntityDialog, LazyLoadInclude, SaveInitiator, SaveResponse, TabsExtensions, reloadLookup } from "@serenity-is/corelib";
import { DialogUtils } from "@serenity-is/extensions";
import { CustomerForm } from "../ServerTypes/Demo/Northwind.CustomerForm";
import { CustomerRow } from "../ServerTypes/Demo/Northwind.CustomerRow";
import { CustomerService } from "../ServerTypes/Demo/Northwind.CustomerService";
import { NorthwindDbTexts } from "../ServerTypes/Demo/Northwind.NorthwindDbTexts";
import { nsDemoNorthwind } from "../ServerTypes/Namespaces";
import "./CustomerDialog.css";
import { CustomerOrdersGrid } from "./CustomerOrdersGrid";

export class CustomerDialog<P = {}> extends EntityDialog<CustomerRow, P> implements LazyLoadInclude<"NorthwindDialogs"> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoNorthwind);

    protected override getFormKey() { return CustomerForm.formKey; }
    protected override getRowDefinition() { return CustomerRow; }
    protected override getService() { return CustomerService.baseUrl; }

    protected form = new CustomerForm(this);

    declare private ordersGrid: { customerID: string, openDialogsAsPanel?: boolean };
    declare private loadedState: string;

    protected override async deferredInit() {
        await super.deferredInit();

        this.byId('NoteList').closest('.field').hide();

        // an application with the notes on the records adds its own Notes tab to the dialog, in place of this one
        if ((await DialogAddons.getAddons(CustomerRow.localTextPrefix)).some(x => x.Key === "Notes")) {
            const pane = this.byId('TabNotes').getNode();
            this.domNode?.querySelector(`a[href="#${pane?.id}"]`)?.closest("li").remove();
            pane?.remove();
        }
        else {
            this.byId('NoteList').appendTo(this.byId('TabNotes'));
        }
    }

    override initDialog() {
        super.initDialog();
        // a dialog with the guard of the unsaved changes, see useUnsavedChangesGuard, has it instead
        if (!this.useUnsavedChangesGuard())
            DialogUtils.pendingChangesConfirmation(this.domNode, () => this.getSaveState() != this.loadedState);
    }

    getSaveState() {
        try {
            return JSON.stringify(this.getSaveEntity());
        }
        catch (e) {
            return null;
        }
    }

    protected override loadResponse(data: any) {
        super.loadResponse(data);
        this.loadedState = this.getSaveState();
    }

    protected override loadEntity(entity: CustomerRow) {
        super.loadEntity(entity);

        TabsExtensions.setDisabled(this.tabs, 'Orders', this.isNewOrDeleted());

        this.ordersGrid.customerID = entity.CustomerID;
    }

    protected override onSaveSuccess(response: SaveResponse, initiator: SaveInitiator) {
        super.onSaveSuccess(response, initiator);

        reloadLookup('Northwind.Customer');
    }

    /** The grid of the Orders tab, which a subclass may replace with another that has a `customerID` property. */
    protected getOrdersGridType(): any {
        return CustomerOrdersGrid;
    }

    protected override renderContents(): any {
        const id = this.useIdPrefix();
        const OrdersGrid = this.getOrdersGridType();
        return (
            <div id={id.Tabs} class="s-DialogContent">
                <ul>
                    <li><a href={'#' + id.TabInfo}><span>{NorthwindDbTexts.Customer.EntitySingular}</span></a></li>
                    <li><a href={'#' + id.TabNotes}><span>{NorthwindDbTexts.Note.EntityPlural}</span></a></li>
                    <li><a href={'#' + id.TabOrders}><span>{NorthwindDbTexts.Order.EntityPlural}</span></a></li>
                </ul>
                <div id={id.TabInfo} class="tab-pane s-TabInfo">
                    <div id={id.Toolbar} class="s-DialogToolbar">
                    </div>
                    <form id={id.Form} action="" class="s-Form">
                        <div id={id.PropertyGrid}></div>
                    </form>
                </div>
                <div id={id.TabNotes} class="tab-pane s-TabNotes">
                </div>
                <div id={id.TabOrders} class="tab-pane s-TabOrders">
                    <OrdersGrid id={id.OrdersGrid} ref={(grid: any) => {
                        this.ordersGrid = grid;
                        // force order dialog to open in Dialog mode instead of Panel mode
                        // which is set as default on OrderDialog with @panelAttribute
                        this.ordersGrid.openDialogsAsPanel = false;
                    }} />
                </div>
            </div>
        )
    }
}
