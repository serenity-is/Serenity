import { gridPageInit } from "@serenity-is/corelib";
import { SupplierDialog, SupplierRow, SupplierService } from "@serenity-is/demo.northwind";
import { SelectableEntityGrid } from "@serenity-is/extensions";
import { SampleInfo } from "../../../sample-info";
import { RowSelectionSampleColumns } from "../../../ServerTypes/Demo";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";

export default () => {
    gridPageInit(RowSelectionGrid);

    return <SampleInfo sources={["RowSelectionSampleColumns.cs", "/common-features/src/extensions/Modules/Widgets/SelectableEntityGrid.ts"]}>
        <p>The grid extends <em>SelectableEntityGrid</em> instead of <em>EntityGrid</em>, so a click highlights a row, and the
            texts in the cells can be selected to copy them. You can also use the code of that class in a grid of yours, without
            changing its base class.</p>
        <p>Thanks to @marcobisio for the original sample on GitHub.</p>
    </SampleInfo>
}

export class RowSelectionGrid<P = {}> extends SelectableEntityGrid<SupplierRow, P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override getColumnsKey() { return RowSelectionSampleColumns.columnsKey; }
    protected override getDialogType() { return SupplierDialog; }
    protected override getRowDefinition() { return SupplierRow; }
    protected override getService() { return SupplierService.baseUrl; }

    protected override initSleekGrid() {
        super.initSleekGrid();

        // select the first row once, when the rows are loaded for the first time
        const selectFirst = () => {
            if (!this.view.getLength())
                return;
            this.view.onDataLoaded.unsubscribe(selectFirst);
            this.sleekGrid.setSelectedRows([0]);
        };
        this.view.onDataLoaded.subscribe(selectFirst);
    }
}