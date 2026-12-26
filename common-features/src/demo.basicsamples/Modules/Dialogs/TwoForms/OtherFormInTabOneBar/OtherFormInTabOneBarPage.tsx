import { Fluent, PropertyGrid, SaveResponse, TabsExtensions, Validator, getForm, gridPageInit, reloadLookup, toId, validateOptions } from "@serenity-is/corelib";
import { CustomerForm, CustomerRow, CustomerService, openSampleRecord, OrderDialog, OrderGrid, OrderRow } from "@serenity-is/demo.northwind";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";
import { SampleInfo } from "../../../sample-info";

export default () => {
    const grid = gridPageInit(OtherFormInTabOneBarGrid);
    openSampleRecord(grid, {
        // the sample is about the second tab
        onOpen: (dialog: OtherFormOneBarDialog) => TabsExtensions.selectTab(dialog["tabs"], "Customer")
    });

    return <SampleInfo>
        <p>The customer of the order is edited in a tab of the order dialog, and the Save button of the dialog saves both of them.</p>
        <p><b>Try it:</b> clear the company name of the customer, go to the Order tab, and save. The tab with the error opens.</p>
    </SampleInfo>
};

/**
 * Subclass of OrderGrid to override dialog type to OtherFormInTabOneBarDialog
 */
export class OtherFormInTabOneBarGrid extends OrderGrid {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override getDialogType() { return OtherFormOneBarDialog; }
}

/**
 * Our custom order dialog subclass that will have a tab to display and edit selected customer details.
 * Saves both forms with the Save button of the dialog
 */
export class OtherFormOneBarDialog<P = {}> extends OrderDialog<P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    declare private customerPropertyGrid: PropertyGrid;
    declare private customerValidator: any;
    private selfChange = 0;
    /** The customer whose details are in the form, which are saved only for that one */
    declare private loadedCustomerId: string;

    protected override async deferredInit() {
        await super.deferredInit();

        this.form.CustomerID.change(e => {
            if (this.selfChange)
                return;

            const customerID = this.customerId;

            TabsExtensions.setDisabled(this.tabs, 'Customer', !customerID);

            // the details of the previous customer don't stay in the form until the ones of this one are loaded
            this.loadedCustomerId = null;
            this.customerPropertyGrid.load({});

            if (!customerID)
                return;

            // load selected customer into customer form by calling CustomerService
            CustomerService.Retrieve({
                EntityId: customerID
            }, response => {
                // another one may be selected, or the dialog closed, by now
                if (!this.domNode || this.customerId !== customerID)
                    return;

                this.customerPropertyGrid.load(response.Entity);
                this.loadedCustomerId = customerID;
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

    // Save the customer and the order 
    protected async saveCustomer(callback: (response: SaveResponse) => void, onSuccess?: (response: SaveResponse) => void) {
        const id = this.customerId;
        if (!id || this.loadedCustomerId !== id) {
            // If there is no customer, or its details are not loaded yet, we save only Order entity
            onSuccess(null);
        }
        else {
            // Get current tab
            const currTab = TabsExtensions.activeTabKey(this.tabs);

            // Select the correct tab and validate to see the error message in tab
            TabsExtensions.selectTab(this.tabs, "Customer")
            if (!this.customerValidator.form()) {
                return;
            }

            // Re-select initial tab
            TabsExtensions.selectTab(this.tabs, currTab)

            // prepare an empty entity to serialize customer details into
            const c: CustomerRow = {};
            this.customerPropertyGrid.save(c);

            return CustomerService.Update({
                EntityId: id,
                Entity: c
            }, response => {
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

                onSuccess(response);
            });
        }
    }

    // Call super.save to save Order entity
    protected saveOrder(callback: (response: SaveResponse) => void) {
        super.save(callback);
    }

    protected saveAll(callback: (response: SaveResponse) => void) {
        return this.saveCustomer(callback,
            // If customer success, save Order entity
            () => this.saveOrder(callback)
        );
    }

    // This is called when save/update button is pressed
    protected override save(callback: (response: SaveResponse) => void): PromiseLike<SaveResponse> {
        return this.saveAll(callback);
    }

    protected override renderContents(): any {
        const id = this.useIdPrefix();
        return (<>
            <div id={id.Toolbar} class="s-DialogToolbar">
            </div>
            <div id={id.Tabs} class="s-DialogContent">
                <ul>
                    <li><a href={'#' + id.TabOrder}><span>Order</span></a></li>
                    <li><a href={'#' + id.TabCustomer}><span>Customer</span></a></li>
                </ul>
                <div id={id.TabOrder} class="tab-pane s-TabOrder">
                    <form id={id.Form} action="" class="s-Form">
                        <div id={id.PropertyGrid}></div>
                    </form>
                </div>
                <div id={id.TabCustomer} class="tab-pane s-TabCustomer">
                    <form id={id.CustomerForm} action="" class="s-Form" ref={el => this.customerValidator = new Validator(el, validateOptions({}))}>
                        <PropertyGrid ref={pg => this.customerPropertyGrid = pg} idPrefix={this.idPrefix + "_Customer_"}
                            items={getForm(CustomerForm.formKey).filter(x => x.name != 'CustomerID' && x.name != "NoteList")} />
                    </form>
                </div>
            </div>
        </>)
    }
}