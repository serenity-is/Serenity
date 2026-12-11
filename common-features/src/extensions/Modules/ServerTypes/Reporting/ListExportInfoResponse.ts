import { ServiceResponse } from "@serenity-is/corelib";

export interface ListExportInfoResponse extends ServiceResponse {
    TotalCount?: number;
    MaxRows?: number;
    MaxListRows?: number;
    Formats?: string[];
}