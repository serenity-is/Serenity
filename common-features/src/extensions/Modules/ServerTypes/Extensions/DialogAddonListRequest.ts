import { ServiceRequest } from "@serenity-is/corelib";

export interface DialogAddonListRequest extends ServiceRequest {
    EntityType?: string;
}