import { EntityDialogTexts, Fluent, PropertyGrid, TabsExtensions, Toolbar, Validator, getForm, gridPageInit, notifySuccess, reloadLookup, toId, validateOptions } from "@serenity-is/corelib";
import { CustomerForm, CustomerRow, CustomerService, openSampleRecord, OrderDialog, OrderGrid, OrderRow } from "@serenity-is/demo.northwind";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";
import { SampleInfo } from "../../../sample-info";

export default () => {
    const grid = gridPageInit(OtherFormInTabGrid);
    openSampleRecord(grid, {
        // the sample is about the second tab
        onOpen: (dialog: OtherFormInTabDialog) => TabsExtensions.selectTab(dialog["tabs"], "Customer")
    });

    return <SampleInfo>
        <p>The customer of the order is edited in a tab of the order dialog. It has a toolbar of its own, so the customer and the
            order are saved separately.</p>
        <p><b>Try it:</b> change the customer below and click Save in the tab.</p>
    </SampleInfo>
};

/**
 * Subclass of OrderGrid to override dialog type to OtherFormInTabDialog
 */
export class OtherFormInTabGrid<P = {}> extends OrderGrid<P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override getDialogType() { return OtherFormInTabDialog; }
}

/**
 * Our custom order dialog subclass that will have a tab to display and edit selected customer details.
 */
export class OtherFormInTabDialog<P = {}> extends OrderDialog<P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    declare private customerValidator: any;
    declare private customerPropertyGrid: PropertyGrid;
    private selfChange = 0;
    /** The customer whose details are in the form, which are saved only for that one */
    declare private loadedCustomerId: string;

    protected override async deferredInit() {
        await super.deferredInit();

        this.form.CustomerID.change(e => {
            if (this.selfChange)
                return;

            const customerId = this.customerId;

            TabsExtensions.setDisabled(this.tabs, 'Customer', !customerId);

            // the details of the previous customer don't stay in the form until the ones of this one are loaded
            this.loadedCustomerId = null;
            this.customerPropertyGrid.load({});

            if (!customerId)
                return;

            // load selected customer into customer form by calling CustomerService
            CustomerService.Retrieve({
                EntityId: customerId
            }, response => {
                // another one may be selected, or the dialog closed, by now
                if (!this.domNode || this.customerId !== customerId)
                    return;

                this.customerPropertyGrid.load(response.Entity);
                this.loadedCustomerId = customerId;
            });
        });
    }

    get customerId() {
        return toId(this.form.CustomerID.value);
    }

    protected override loadEntity(entity: OrderRow) {
        super.loadEntity(entity);
        TabsExtensions.setDisabled(this.tabs, 'Customer', !this.customerId);
    }

    private async customerSaveClick() {
        const id = this.customerId;
        if (!id || this.loadedCustomerId !== id)
            return;

        if (!this.customerValidator.form())
            return;

        // prepare an empty entity to serialize customer details into
        const c: CustomerRow = {};
        this.customerPropertyGrid.save(c);

        CustomerService.Update({
            EntityId: id,
            Entity: c
        }, () => {
            // reload customer list just in case
            reloadLookup(CustomerRow.lookupKey);

            // set flag that we are triggering customer select change event
            // otherwise active tab will change to first one
            this.selfChange++;
            try {
                // trigger change so that customer select updates its text
                // in case if Company Name is changed
                Fluent.trigger(this.form.CustomerID.domNode, "change");
            }
            finally {
                this.selfChange--;
            }

            notifySuccess("Saved customer details");
        });
    }

    protected override renderContents(): any {
        const id = this.useIdPrefix();
        return (
            <div id={id.Tabs} class="s-DialogContent">
                <ul>
                    <li><a href={'#' + id.TabOrder}><span>Order</span></a></li>
                    <li><a href={'#' + id.TabCustomer}><span>Customer</span></a></li>
                </ul>
                <div id={id.TabOrder} class="tab-pane">
                    <div id={id.Toolbar} class="s-DialogToolbar"></div>
                    <form id={id.Form} action="" class="s-Form">
                        <div id={id.PropertyGrid}></div>
                    </form>
                </div>
                <div id={id.TabCustomer} class="tab-pane">
                    <Toolbar class="s-DialogToolbar" buttons={[{
                        cssClass: "apply-changes-button",
                        title: EntityDialogTexts.SaveButton,
                        onClick: () => this.customerSaveClick()
                    }]} />
                    <form action="" class="s-Form" ref={el => this.customerValidator = new Validator(el, validateOptions())}>
                        <PropertyGrid ref={pg => this.customerPropertyGrid = pg} idPrefix={id.Customer_}
                            items={getForm(CustomerForm.formKey).filter(x => x.name != CustomerRow.Fields.CustomerID)} />
                    </form>
                </div>
            </div>
        );
    }
}