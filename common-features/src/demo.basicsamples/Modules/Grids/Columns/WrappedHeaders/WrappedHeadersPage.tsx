import { EntityGrid, gridPageInit } from "@serenity-is/corelib";
import { OrderDialog, OrderRow, OrderService } from "@serenity-is/demo.northwind";
import { SampleInfo } from "../../../sample-info";
import { WrappedHeadersColumns } from "../../../ServerTypes/Demo";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";
import "./WrappedHeadersPage.css";

export default () => {
    gridPageInit(WrappedHeadersGrid);

    return <SampleInfo sources={[".css", "WrappedHeadersColumns.cs"]}>
        <p>The long titles of the columns wrap into several lines, instead of being cut. It only needs a few CSS rules for the
            class of the grid, <code>.s-Demo-BasicSamples-WrappedHeadersGrid</code>.</p>
    </SampleInfo>
}

export class WrappedHeadersGrid<P = {}> extends EntityGrid<OrderRow, P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override getColumnsKey() { return WrappedHeadersColumns.columnsKey; }
    protected override getDialogType() { return OrderDialog; }
    protected override getRowDefinition() { return OrderRow; }
    protected override getService() { return OrderService.baseUrl; }
}
