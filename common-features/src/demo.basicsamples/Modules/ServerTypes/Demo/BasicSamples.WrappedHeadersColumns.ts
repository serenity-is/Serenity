import { ColumnsBase, fieldsProxy } from "@serenity-is/corelib";
import { OrderRow } from "@serenity-is/demo.northwind";
import { Column } from "@serenity-is/sleekgrid";

export interface WrappedHeadersColumns {
    OrderID: Column<OrderRow>;
    CustomerCompanyName: Column<OrderRow>;
    OrderDate: Column<OrderRow>;
    RequiredDate: Column<OrderRow>;
    ShippedDate: Column<OrderRow>;
    Freight: Column<OrderRow>;
}

export class WrappedHeadersColumns extends ColumnsBase<OrderRow> {
    static readonly columnsKey = 'BasicSamples.WrappedHeaders';
    static readonly Fields = fieldsProxy<WrappedHeadersColumns>();
}