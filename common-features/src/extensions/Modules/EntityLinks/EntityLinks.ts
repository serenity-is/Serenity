import { DialogTypeRegistry, getWindowLocation, resolveUrl, TabsExtensions } from "@serenity-is/corelib";
import type { EntityLink } from "../ServerTypes/Extensions/EntityLink";

/** Whether the dialog of a link is registered, or can be loaded lazily, on this page. */
function hasDialog(link: EntityLink): boolean {
    return !!link.DialogType && DialogTypeRegistry.isAvailable(link.DialogType);
}

/**
 * Whether a link of a record can be opened: it has a dialog type that is registered or can be loaded lazily on this
 * page, or a page. A link that has neither is shown as text instead.
 */
export function canOpenEntityLink(link: EntityLink | null | undefined): boolean {
    return !!link && (hasDialog(link) || !!link.Url);
}

/**
 * Opens the record of a link, as the server resolved it (see IEntityLinkResolver): its dialog in place, on its tab if
 * the link has one, when the page has the dialog, else its page.
 * @returns The dialog that was opened, if any.
 */
export async function openEntityLink(link: EntityLink | null | undefined): Promise<any> {
    if (!link)
        return null;

    if (!hasDialog(link)) {
        if (link.Url)
            getWindowLocation().href = resolveUrl(link.Url);
        return null;
    }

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
