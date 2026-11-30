import { ServiceResponse } from "@serenity-is/corelib";
import { DialogAddon } from "./DialogAddon";

export interface DialogAddonListResponse extends ServiceResponse {
    Addons?: DialogAddon[];
}