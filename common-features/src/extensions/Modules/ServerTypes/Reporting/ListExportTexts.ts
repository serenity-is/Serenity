import { proxyTexts } from "@serenity-is/corelib";

export const ListExportTexts: {
    asKey(): typeof ListExportTexts;
    asTry(): typeof ListExportTexts;
    readonly ColumnsOfAnotherList: string;
    readonly NoColumns: string;
    readonly NotAList: string;
    readonly NotAllowed: string;
    readonly TooManyExports: string;
    readonly TooManyRows: string;
    readonly UnknownColumn: string;
    readonly UnknownColumns: string;
    readonly UnknownFormat: string;
} = /*#__PURE__*/ proxyTexts({}, 'Validation.ListExport.', {}) as any;