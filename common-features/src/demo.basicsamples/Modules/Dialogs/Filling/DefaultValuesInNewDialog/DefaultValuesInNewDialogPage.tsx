import { type DataGridOptions, faIcon, formatDate, gridPageInit } from "@serenity-is/corelib";
import { EmployeeRow, openSampleRecord, OrderDialog, OrderGrid, OrderRow, ProductRow, ShipperRow } from "@serenity-is/demo.northwind";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";
import { SampleInfo } from "../../../sample-info";

export default () => {
    // the New Order button stays in the toolbar with the other two, instead of the header of the page, and the title of
    // the grid is left out
    const grid = gridPageInit(DefaultValuesInNewGrid, { titleElement: () => { } });
    openSampleRecord(grid, { isNew: true });

    return <SampleInfo>
        <p>You might want to prefill some fields in new entity dialog.</p>
        <p>It is possible to set field defaults in row / form server side using [DefaultValue] attributes. For example,
            in new order dialog, Order Date is set to today using such an attribute in form definition.</p>
        <p>The new order below has its customer, employee, required date and shipper filled in on the client side, by the
            New Order button of the grid.</p>
        <p><b>Try it:</b> close the order to see the grid. The two buttons next to New Order start an order in other ways, one of
            them with its first detail.</p>
    </SampleInfo>
}

export class DefaultValuesInNewGrid extends OrderGrid<DataGridOptions> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    /**
     * This method is called when New Item button is clicked.
     * By default, it calls EditItem with an empty entity.
     * This is a good place to fill in default values for New Item button.
     */
    protected override async addButtonClick() {
        this.editItem({
            CustomerID: 'ANTON',
            RequiredDate: formatDate(new Date(), 'yyyy-MM-dd'),
            EmployeeID: (await EmployeeRow.getLookupAsync()).items
                .filter(x => x.FullName === 'Robert King')[0].EmployeeID,
            ShipVia: (await ShipperRow.getLookupAsync()).items
                .filter(x => x.CompanyName === 'Speedy Express')[0].ShipperID
        } satisfies OrderRow);
    }

    /** The filters of the order grid are left out, as this sample is about its buttons */
    protected override createQuickFilters() { }

    protected override getButtons() {
        // preserving default New Item button
        const buttons = super.getButtons();

        buttons.push({
            title: 'Add Order from the Queen',
            separator: true,
            cssClass: 'add-queen-order-button',
            icon: faIcon("crown"),
            kind: "outline-primary",
            onClick: async () => {
                // using EditItem method as a shortcut to create a new Order dialog,
                // bind to its events, load our order row, and open dialog
                this.editItem({
                    CustomerID: 'QUEEN',
                    EmployeeID: (await EmployeeRow.getLookupAsync()).items
                        .filter(x => x.FullName === 'Nancy Davolio')[0].EmployeeID,
                    ShipVia: (await ShipperRow.getLookupAsync()).items
                        .filter(x => x.CompanyName === 'United Package')[0].ShipperID
                } satisfies OrderRow);
            }
        });

        buttons.push({
            title: 'Add Order with 5 Chai by Laura',
            cssClass: 'add-chai-order-button',
            icon: faIcon("mug-hot"),
            kind: "outline-success",
            onClick: async () => {
                // we could use EditItem here too, but for demonstration
                // purposes we are manually creating dialog this time
                const dlg = new OrderDialog();

                // let grid watch for changes to manually created dialog, 
                // so when a new item is saved, grid can refresh itself
                this.initDialog(dlg);

                // get a reference to product Chai
                const chai = (await ProductRow.getLookupAsync()).items
                    .filter(x => x.ProductName === 'Chai')[0];

                // LoadEntityAndOpenDialog, loads an OrderRow 
                // to dialog and opens it
                const lauraCallahanID = (await EmployeeRow.getLookupAsync()).items
                    .filter(x => x.FullName === 'Laura Callahan')[0].EmployeeID;

                dlg.loadEntityAndOpenDialog({
                    CustomerID: 'GOURL',
                    EmployeeID: lauraCallahanID,
                    DetailList: [{
                        ProductID: chai.ProductID,
                        ProductName: chai.ProductName,
                        UnitPrice: chai.UnitPrice,
                        Quantity: 5,
                        LineTotal: chai.UnitPrice * 5
                    }]
                } satisfies OrderRow);
            }
        });

        return buttons;
    }
}