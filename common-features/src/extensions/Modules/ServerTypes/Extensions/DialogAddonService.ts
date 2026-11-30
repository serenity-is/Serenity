import { ServiceOptions, serviceRequest } from "@serenity-is/corelib";
import { DialogAddonListRequest } from "./DialogAddonListRequest";
import { DialogAddonListResponse } from "./DialogAddonListResponse";

export namespace DialogAddonService {
    export const baseUrl = 'Extensions/DialogAddon';

    export declare function List(request: DialogAddonListRequest, onSuccess?: (response: DialogAddonListResponse) => void, opt?: ServiceOptions<any>): PromiseLike<DialogAddonListResponse>;

    export const Methods = {
        List: "Extensions/DialogAddon/List"
    } as const;

    [
        'List'
    ].forEach(x => {
        (<any>DialogAddonService)[x] = function (r, s, o) {
            return serviceRequest(baseUrl + '/' + x, r, s, o);
        };
    });
}