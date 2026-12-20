import { ColumnsBase, fieldsProxy } from "@serenity-is/corelib";
import { ProductRow } from "@serenity-is/demo.northwind";
import { Column } from "@serenity-is/sleekgrid";

export interface GroupingAndSummariesColumns {
    ProductName: Column<ProductRow>;
    CategoryName: Column<ProductRow>;
    SupplierCompanyName: Column<ProductRow>;
    UnitPrice: Column<ProductRow>;
    UnitsInStock: Column<ProductRow>;
    UnitsOnOrder: Column<ProductRow>;
    ReorderLevel: Column<ProductRow>;
}

export class GroupingAndSummariesColumns extends ColumnsBase<ProductRow> {
    static readonly columnsKey = 'BasicSamples.GroupingAndSummaries';
    static readonly Fields = fieldsProxy<GroupingAndSummariesColumns>();
}