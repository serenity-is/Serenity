import { Criteria, EntityGrid, ListRequest, gridPageInit } from "@serenity-is/corelib";
import { ProductDialog, ProductRow, ProductService } from "@serenity-is/demo.northwind";
import { SampleInfo } from "../../../sample-info";
import { FilteredByCriteriaColumns } from "../../../ServerTypes/Demo";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";

export default () => {
    gridPageInit(GridFilteredByCriteria);

    return <SampleInfo sources={["FilteredByCriteriaColumns.cs"]}>
        <p>The user can clear the filters of a grid, like its search box and quick filters. A page that should only show some of
            the records sends a condition of its own with each request, as the <em>Criteria</em> of the list request.</p>
        <p>This grid only has the products with more than 10 units in stock, which are not discontinued, and not in the
            Condiments category.</p>
    </SampleInfo>
}

export class GridFilteredByCriteria<P = {}> extends EntityGrid<ProductRow, P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override getColumnsKey() { return FilteredByCriteriaColumns.columnsKey; }
    protected override getDialogType() { return ProductDialog; }
    protected override getRowDefinition() { return ProductRow; }
    protected override getService() { return ProductService.baseUrl; }

    protected override setViewParams() {
        super.setViewParams();

        // view object is the data source for grid (SlickRemoteView)
        // this is an EntityGrid so its Params object is a ListRequest
        const request = this.view.params as ListRequest;

        // list request has a Criteria parameter
        // we AND criteria here to existing one because 
        // otherwise we might clear filter set by 
        // an edit filter dialog if any.

        const fld = ProductRow.Fields;
        request.Criteria = Criteria.and(request.Criteria,
            Criteria(fld.UnitsInStock).gt(10),
            Criteria(fld.CategoryName).ne('Condiments'),
            Criteria(fld.Discontinued).eq(0));
    }
}