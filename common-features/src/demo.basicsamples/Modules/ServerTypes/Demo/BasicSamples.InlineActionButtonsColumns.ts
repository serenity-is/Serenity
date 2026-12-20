import { ColumnsBase, fieldsProxy } from "@serenity-is/corelib";
import { CustomerRow } from "@serenity-is/demo.northwind";
import { Column } from "@serenity-is/sleekgrid";

export interface InlineActionButtonsColumns {
    CompanyName: Column<CustomerRow>;
    ContactName: Column<CustomerRow>;
    Country: Column<CustomerRow>;
    City: Column<CustomerRow>;
    Phone: Column<CustomerRow>;
}

export class InlineActionButtonsColumns extends ColumnsBase<CustomerRow> {
    static readonly columnsKey = 'BasicSamples.InlineActionButtons';
    static readonly Fields = fieldsProxy<InlineActionButtonsColumns>();
}