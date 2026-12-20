import { ColumnsBase, fieldsProxy } from "@serenity-is/corelib";
import { OrderRow, OrderShippingState, ShipperFormatter } from "@serenity-is/demo.northwind";
import { Column } from "@serenity-is/sleekgrid";

export interface InitialFiltersColumns {
    OrderID: Column<OrderRow>;
    CustomerCompanyName: Column<OrderRow>;
    OrderDate: Column<OrderRow>;
    ShippingState: Column<OrderRow>;
    ShippedDate: Column<OrderRow>;
    ShipViaCompanyName: Column<OrderRow>;
}

export class InitialFiltersColumns extends ColumnsBase<OrderRow> {
    static readonly columnsKey = 'BasicSamples.InitialFilters';
    static readonly Fields = fieldsProxy<InitialFiltersColumns>();
}

[OrderShippingState, ShipperFormatter]; // referenced types