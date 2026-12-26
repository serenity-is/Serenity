import { EntityDialog, gridPageInit, toId } from "@serenity-is/corelib";
import { CustomerRow, CustomerService, openSampleRecord, OrderGrid, OrderRow, OrderService } from "@serenity-is/demo.northwind";
import { PopulateLinkedDataForm } from "../../../ServerTypes/Demo";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";
import { SampleInfo } from "../../../sample-info";

export default () => {
    const grid = gridPageInit(PopulateLinkedDataGrid);
    openSampleRecord(grid);

    return <SampleInfo sources={["PopulateLinkedDataForm.cs"]}>
        <p>The details of the customer are fields of the order form. They are filled in when a customer is selected, with
            the <em>Retrieve</em> service of the customers.</p>
        <p><b>Try it:</b> change the customer of the order below.</p>
    </SampleInfo>
};

/**
 * A subclass of OrderGrid that launches PopulateLinkedDataDialog
 */
export class PopulateLinkedDataGrid extends OrderGrid {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override getDialogType() { return PopulateLinkedDataDialog; }
}

export class PopulateLinkedDataDialog<P = {}> extends EntityDialog<OrderRow, P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override getFormKey() { return PopulateLinkedDataForm.formKey; }
    protected override getRowDefinition() { return OrderRow; }
    protected override getService() { return OrderService.baseUrl; }

    protected form = new PopulateLinkedDataForm(this);

    /** The lines are only loaded when asked for, and saving without them would delete them, see OrderRow.DetailList */
    protected override getLoadByIdRequest(id: any) {
        return { ...super.getLoadByIdRequest(id), IncludeColumns: [OrderRow.Fields.DetailList] };
    }

    protected override async deferredInit() {
        await super.deferredInit();

        // "changeSelect2" is only fired when user changes the selection
        // but "change" is fired when dialog sets customer on load too
        // so we prefer "changeSelect2", as initial customer details 
        // will get populated by initial load, we don't want extra call
        this.form.CustomerID.changeSelect2(async e => {
            const customerID = toId(this.form.CustomerID.value);
            if (!customerID) {
                this.setCustomerDetails({});
                return;
            }

            CustomerService.Retrieve({
                EntityId: customerID
            }, response => {
                this.setCustomerDetails(response.Entity);
            });
        });
    }

    private setCustomerDetails(details: CustomerRow) {
        this.form.CustomerCity.value = details.City;
        this.form.CustomerContactName.value = details.ContactName;
        this.form.CustomerContactTitle.value = details.ContactTitle;
        this.form.CustomerCountry.value = details.Country;
        this.form.CustomerFax.value = details.Fax;
        this.form.CustomerPhone.value = details.Phone;
        this.form.CustomerRegion.value = details.Region;
    }

    /**
     * This dialog will have CSS class "s-PopulateLinkedDataDialog"
     * We are changing it here to "s-OrderDialog", to make it use default OrderDialog styles
     * This has no effect other than looks on populate linked data demonstration
     */
    protected override getCssClass() {
        return super.getCssClass() + " s-OrderDialog s-Demo-Northwind-OrderDialog";
    }
}