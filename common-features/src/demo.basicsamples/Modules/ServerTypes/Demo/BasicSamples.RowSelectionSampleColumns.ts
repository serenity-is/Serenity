import { ColumnsBase, fieldsProxy } from "@serenity-is/corelib";
import { SupplierRow } from "@serenity-is/demo.northwind";
import { Column } from "@serenity-is/sleekgrid";

export interface RowSelectionSampleColumns {
    CompanyName: Column<SupplierRow>;
    ContactName: Column<SupplierRow>;
    Phone: Column<SupplierRow>;
    Country: Column<SupplierRow>;
    City: Column<SupplierRow>;
}

export class RowSelectionSampleColumns extends ColumnsBase<SupplierRow> {
    static readonly columnsKey = 'BasicSamples.RowSelection';
    static readonly Fields = fieldsProxy<RowSelectionSampleColumns>();
}