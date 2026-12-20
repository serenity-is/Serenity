import { ColumnsBase, fieldsProxy } from "@serenity-is/corelib";
import { OrderRow } from "@serenity-is/demo.northwind";
import { Column } from "@serenity-is/sleekgrid";

export interface CustomLinksColumns {
    OrderID: Column<OrderRow>;
    CustomerCompanyName: Column<OrderRow>;
    OrderDate: Column<OrderRow>;
    EmployeeFullName: Column<OrderRow>;
    ShipCountry: Column<OrderRow>;
}

export class CustomLinksColumns extends ColumnsBase<OrderRow> {
    static readonly columnsKey = 'BasicSamples.CustomLinks';
    static readonly Fields = fieldsProxy<CustomLinksColumns>();
}