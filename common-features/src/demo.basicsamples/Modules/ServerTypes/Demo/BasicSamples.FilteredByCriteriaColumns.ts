import { ColumnsBase, fieldsProxy } from "@serenity-is/corelib";
import { ProductRow } from "@serenity-is/demo.northwind";
import { Column } from "@serenity-is/sleekgrid";

export interface FilteredByCriteriaColumns {
    ProductName: Column<ProductRow>;
    CategoryName: Column<ProductRow>;
    UnitsInStock: Column<ProductRow>;
    Discontinued: Column<ProductRow>;
    UnitPrice: Column<ProductRow>;
}

export class FilteredByCriteriaColumns extends ColumnsBase<ProductRow> {
    static readonly columnsKey = 'BasicSamples.FilteredByCriteria';
    static readonly Fields = fieldsProxy<FilteredByCriteriaColumns>();
}