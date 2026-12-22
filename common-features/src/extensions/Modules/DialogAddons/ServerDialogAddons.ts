import type { DialogAddon, DialogAddonSource } from "@serenity-is/corelib";
import { DialogAddonService } from "../ServerTypes/Extensions/DialogAddonService";

/**
 * A source of the addons of the dialogs (see DialogAddons.addSource of corelib) that asks the providers of the server
 * (IDialogAddonProvider) with the DialogAddon service, e.g. for the History tab of the audit log. An entity type that
 * the server can't give the addons of has none.
 */
export const serverDialogAddonSource: DialogAddonSource = entityType =>
    Promise.resolve(DialogAddonService.List({ EntityType: entityType }, null, {
        blockUI: false,
        onError: () => true // no message, only a dialog without addons
    })).then(response => (response?.Addons ?? []) as DialogAddon[], () => []);
