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
 * Selects a tab of an entity dialog, after the record is loaded, e.g. "Notes". It waits for the tab for a while, as the
 * addons of the dialog can add it later, and does nothing when the dialog has no such tab.
 * @param dialog - The dialog.
 * @param tabKey - The key of the tab.
 */
export function selectDialogTab(dialog: any, tabKey: string): void {
    const trySelect = (times: number) => {
        const node: HTMLElement = dialog.domNode;
        if (!node)
            return;
        const tabs = Array.from(node.querySelectorAll<HTMLElement>("ul.nav, ul.ui-tabs-nav")).map(x => x.parentElement)
            .find(x => TabsExtensions.indexByKey(x)[tabKey] != null);
        if (tabs) {
            if (TabsExtensions.activeTabKey(tabs) !== tabKey)
                TabsExtensions.selectTab(tabs, tabKey);
        }
        else if (times > 1)
            setTimeout(() => trySelect(times - 1), 100);
    };
    trySelect(50);

    // a dialog with tabs in its template selects the first one when it opens, which is right after its record is loaded,
    // or once its animation ends
    setTimeout(() => {
        if (dialog.domNode) {
            trySelect(1);
            dialog.onOpen?.(() => trySelect(1), { oneOff: true });
        }
    });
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
    const selectTab = () => link.DialogTab && selectDialogTab(dialog, link.DialogTab);
    if (link.DialogId != null && typeof dialog.loadByIdAndOpenDialog === "function")
        dialog.loadByIdAndOpenDialog(link.DialogId, undefined, selectTab);
    else {
        dialog.dialogOpen?.();
        selectTab();
    }

    return dialog;
}
