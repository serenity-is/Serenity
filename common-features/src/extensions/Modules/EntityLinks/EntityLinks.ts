import { DialogTypeRegistry, resolveUrl, TabsExtensions } from "@serenity-is/corelib";
import type { EntityLink } from "../ServerTypes/Extensions/EntityLink";

/**
 * Whether a link of a record can be opened: it has a page, or a dialog type that is registered or can be loaded
 * lazily. A link of a record that has no dialog in the client is shown as text instead.
 */
export function canOpenEntityLink(link: EntityLink | null | undefined): boolean {
    if (!link)
        return false;

    if (link.Url)
        return true;

    return !!link.DialogType && DialogTypeRegistry.isAvailable(link.DialogType);
}

/**
 * Opens the record of a link, as the server resolved it (see IEntityLinkResolver): its dialog in place, on its tab if
 * the link has one, or its page.
 * @returns The dialog that was opened, if any.
 */
export async function openEntityLink(link: EntityLink | null | undefined): Promise<any> {
    if (!link)
        return null;

    if (link.Url) {
        window.location.href = resolveUrl(link.Url);
        return null;
    }

    if (!link.DialogType)
        return null;

    const dialogType: any = await DialogTypeRegistry.tryGetOrLoad(link.DialogType);
    if (!dialogType)
        return null;

    const dialog = new dialogType({});
    if (link.DialogId != null && typeof dialog.loadByIdAndOpenDialog === "function")
        dialog.loadByIdAndOpenDialog(link.DialogId);
    else
        dialog.dialogOpen?.();

    if (link.DialogTab) {
        const tabs = dialog.domNode?.querySelector(".s-PropertyGrid-Tabs, .nav-tabs")?.closest(".s-PropertyGrid, .s-TemplatedDialog, form") ??
            dialog.domNode;
        // the tabs of an entity dialog are there once its record is loaded
        setTimeout(() => tabs && TabsExtensions.selectTab(tabs, link.DialogTab), 0);
    }

    return dialog;
}
