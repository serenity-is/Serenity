import { EntityGrid, gridPageInit, CommonActionKeys } from "@serenity-is/corelib";
import { openSampleRecord, ProductColumns, ProductDialog, ProductRow, ProductService } from "@serenity-is/demo.northwind";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";
import { SampleInfo } from "../../../sample-info";

export default () => {
    const grid = gridPageInit(CloneableEntityGrid);
    openSampleRecord(grid);

    return <SampleInfo>
        <p>This product dialog shows the built-in Duplicate button, which is hidden by default.</p>
        <p><b>Try it:</b> click Duplicate in the product below to create a copy.</p>
        <p>See CloneableEntityDialogPage.tsx for how to show the button and customize the copy.</p>
    </SampleInfo>
}

/** Subclass of ProductGrid to override dialog type to CloneableEntityDialog */
export class CloneableEntityGrid<P = {}> extends EntityGrid<ProductRow, P> {

    protected override getColumnsKey() { return ProductColumns.columnsKey; }
    protected override getDialogType() { return CloneableEntityDialog; }
    protected override getRowDefinition() { return ProductRow; }
    protected override getService() { return ProductService.baseUrl; }
}

export class CloneableEntityDialog extends ProductDialog {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override getToolbarButtons() {
        const buttons = super.getToolbarButtons();

        // a dialog with its buttons in the title bar and the footer has the clone button in its "..." menu, while
        // this sample is about that button, so it is moved out of there
        buttons.find(x => x.action === CommonActionKeys.Clone).inActionsMenu = false;

        return buttons;
    }

    protected override updateInterface() {

        // the clone button is hidden by default, here we show it if it is edit mode (not new). It is done through
        // the toolbar, by the action of the button, instead of toggling the button itself, so it is not undone when
        // the toolbar updates its buttons, and it shows the button though its own `visible` is false
        this.toolbar.setActionHidden(CommonActionKeys.Clone, !this.isEditMode());

        super.updateInterface();
    }

    /** Overriding this method is optional to customize cloned entity */
    protected override getCloningEntity() {
        const clone = super.getCloningEntity();

        // add (Clone) suffix if it's not already added
        const suffix = ' (Clone)';
        if (!(clone.ProductName || '').endsWith(suffix)) {
            clone.ProductName = (clone.ProductName || '') + suffix;
        }

        // it's better to clear image for this sample
        // otherwise we would have to create a temporary copy of it
        // and upload
        clone.ProductImage = null;

        // let's clear fields not logical to be cloned
        clone.UnitsInStock = 0;
        clone.UnitsOnOrder = 0;
        return clone;
    }
}
