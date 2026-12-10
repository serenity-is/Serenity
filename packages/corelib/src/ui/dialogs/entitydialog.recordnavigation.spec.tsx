import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addLocalText, type PropertyItemsData } from "../../base";
import { unmockBSAndJQuery } from "../../test/mocks";
import type { RecordNavigationSource } from "../helpers/recordnavigationsource";
import { CommonActionKeys, type ToolButton } from "../widgets/toolbar";
import { EntityDialog } from "./entitydialog";

class NavDialog extends EntityDialog<any, any> {
    getPropertyItemsData(): PropertyItemsData { return { items: [], additionalItems: [] }; }
    protected override getIdProperty() { return "ID"; }
    get tb() { return this.toolbar; }
    loaded: any[] = [];
    override loadById(id: any, callback?: (response: any) => void): PromiseLike<any> {
        this.loaded.push(id);
        this.loadResponse({ Entity: { ID: id } });
        callback?.({ Entity: { ID: id } });
        return Promise.resolve({ Entity: { ID: id } });
    }
    open(id: any) { this.loadResponse({ Entity: id == null ? {} : { ID: id } }); }
}

class OptOutDialog extends NavDialog {
    protected override useRecordNavigation() { return false; }
}

class NoButtonDialog extends NavDialog {
    protected override getRecordNavigationButton(): ToolButton { return null; }
}

function listSource(ids: number[]): RecordNavigationSource & { handlers: (() => void)[], ids: number[] } {
    const source = {
        ids,
        handlers: [] as (() => void)[],
        getRecordPosition(id: any) {
            const index = source.ids.indexOf(id);
            return index < 0 ? null : { index, total: source.ids.length, hasPrevious: index > 0, hasNext: index < source.ids.length - 1 };
        },
        getAdjacentRecordId: vi.fn((id: any, direction: -1 | 1, lastIndex?: number) => {
            let index = source.ids.indexOf(id);
            if (index < 0)
                index = direction > 0 ? lastIndex - 1 : lastIndex;
            return source.ids[index + direction] ?? null;
        }),
        subscribeRecordsChanged(handler: () => void) {
            source.handlers.push(handler);
            return () => { source.handlers.splice(source.handlers.indexOf(handler), 1); };
        }
    };
    return source;
}

beforeEach(() => {
    addLocalText({
        "Controls.EntityDialog.RecordPosition": "{0} of {1}",
        "Controls.EntityDialog.PreviousRecordButton": "Previous record",
        "Controls.EntityDialog.NextRecordButton": "Next record"
    });
});

const isHidden = (el: HTMLElement) => el.hidden || el.classList.contains("hidden") || el.style.display === "none";
const stepperOf = (dialog: NavDialog) => dialog.tb.domNode.querySelector<HTMLElement>(".stepper-tool-button.record-navigation-button");
const stepOf = (dialog: NavDialog, action: string) => stepperOf(dialog).querySelector<HTMLElement>(`.tool-step[data-action='${action}']`);
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

afterEach(() => {
    EntityDialog.defaultOptions.recordNavigation = null;
    EntityDialog.defaultOptions.unsavedChangesGuard = null;
    EntityDialog.defaultOptions.buttonPlacement = null;
    unmockBSAndJQuery();
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

describe("EntityDialog record navigation", () => {
    it("stays the last button, after the ones a subclass adds", async () => {
        class MoreDialog extends NavDialog {
            protected override getToolbarButtons() {
                return [...super.getToolbarButtons(), { title: "Ship", action: "ship" }];
            }
        }
        const dialog = await new MoreDialog({}).initAsync();
        const all = Array.from(dialog.tb.domNode.querySelectorAll<HTMLElement>("div.tool-button"));
        expect(all[all.length - 1].dataset.action).toBe(CommonActionKeys.RecordNavigation);
        dialog.destroy();
    });

    it("has a hidden stepper without a navigation source", async () => {
        const dialog = await new NavDialog({}).initAsync();
        dialog.open(2);
        expect(stepperOf(dialog)).not.toBeNull();
        expect(isHidden(stepperOf(dialog))).toBe(true);
        dialog.destroy();
    });

    it("shows where its record is in the source, and disables the steps at its ends", async () => {
        const dialog = await new NavDialog({}).initAsync();
        dialog.navigationSource = listSource([1, 2, 3]);
        dialog.open(1);
        expect(isHidden(stepperOf(dialog))).toBe(false);
        expect(stepperOf(dialog).querySelector(".tool-step-text").textContent).toBe("1 of 3");
        expect(stepOf(dialog, CommonActionKeys.PreviousRecord).classList.contains("disabled")).toBe(true);
        expect(stepOf(dialog, CommonActionKeys.NextRecord).classList.contains("disabled")).toBe(false);
        dialog.destroy();
    });

    it("loads the next and the previous record", async () => {
        const dialog = await new NavDialog({}).initAsync();
        dialog.navigationSource = listSource([1, 2, 3]);
        dialog.open(1);
        stepOf(dialog, CommonActionKeys.NextRecord).click();
        await flush();
        expect(dialog.loaded).toEqual([2]);
        expect(dialog.entityId).toBe(2);
        expect(stepperOf(dialog).querySelector(".tool-step-text").textContent).toBe("2 of 3");

        stepOf(dialog, CommonActionKeys.PreviousRecord).click();
        await flush();
        expect(dialog.loaded).toEqual([2, 1]);
        dialog.destroy();
    });

    it("is hidden for a new record, a list of one record, and a record that was never in the list", async () => {
        const dialog = await new NavDialog({}).initAsync();
        dialog.navigationSource = listSource([1, 2]);
        dialog.open(null);
        expect(isHidden(stepperOf(dialog))).toBe(true);
        dialog.open(9);
        expect(isHidden(stepperOf(dialog))).toBe(true);
        dialog.navigationSource = listSource([1]);
        dialog.open(1);
        expect(isHidden(stepperOf(dialog))).toBe(true);
        dialog.destroy();
    });

    it("can still step from a record that is not in the list any more", async () => {
        const dialog = await new NavDialog({}).initAsync();
        const source = listSource([1, 2, 3]);
        dialog.navigationSource = source;
        dialog.open(2);
        source.ids = [1, 3];
        source.handlers.forEach(x => x());
        expect(isHidden(stepperOf(dialog))).toBe(false);
        expect(stepperOf(dialog).querySelector<HTMLElement>(".tool-step-text").hidden).toBe(true);
        stepOf(dialog, CommonActionKeys.NextRecord).click();
        await flush();
        expect(source.getAdjacentRecordId).toHaveBeenCalledWith(2, 1, 1);
        expect(dialog.loaded).toEqual([3]);
        dialog.destroy();
    });

    it("updates when the source tells its records changed, and stops listening when destroyed", async () => {
        const dialog = await new NavDialog({}).initAsync();
        const source = listSource([1, 2]);
        dialog.navigationSource = source;
        dialog.open(2);
        source.ids = [1, 2, 3];
        source.handlers.forEach(x => x());
        expect(stepperOf(dialog).querySelector(".tool-step-text").textContent).toBe("2 of 3");
        expect(stepOf(dialog, CommonActionKeys.NextRecord).classList.contains("disabled")).toBe(false);
        dialog.destroy();
        expect(source.handlers.length).toBe(0);
    });

    it("can be turned off by the default, by the dialog, and by returning no button", async () => {
        const off = await new OptOutDialog({}).initAsync();
        off.navigationSource = listSource([1, 2]);
        off.open(1);
        expect(isHidden(stepperOf(off))).toBe(true);
        off.navigateRecord(1);
        await flush();
        expect(off.loaded).toEqual([]);
        off.destroy();

        const none = await new NoButtonDialog({}).initAsync();
        expect(stepperOf(none)).toBeNull();
        none.destroy();

        EntityDialog.defaultOptions.recordNavigation = false;
        const dialog = await new NavDialog({}).initAsync();
        dialog.navigationSource = listSource([1, 2]);
        dialog.open(1);
        expect(isHidden(stepperOf(dialog))).toBe(true);
        dialog.destroy();
    });

    it("steps only after the unsaved changes are discarded", async () => {
        EntityDialog.defaultOptions.unsavedChangesGuard = true;
        const dialog = await new NavDialog({}).initAsync();
        dialog.navigationSource = listSource([1, 2]);
        dialog.open(1);
        vi.spyOn(dialog, "hasUnsavedChanges").mockReturnValue(true);
        const leave = vi.spyOn(dialog, "leaveGuarded").mockImplementation(() => { });
        dialog.navigateRecord(1);
        await flush();
        expect(leave).toHaveBeenCalledTimes(1);
        expect(dialog.loaded).toEqual([]);
        (leave.mock.calls[0][0] as () => void)();
        await flush();
        expect(dialog.loaded).toEqual([2]);
        dialog.destroy();
    });

    it("puts the record it stepped to into its route", async () => {
        const dialog = await new NavDialog({}).initAsync();
        dialog.navigationSource = listSource([1, 2]);
        dialog.open(1);
        dialog.domNode.dataset.qroute = "edit/1";
        dialog.navigateRecord(1);
        await flush();
        expect(dialog.domNode.dataset.qroute).toBe("edit/2");
        dialog.destroy();
    });

    it("is before the actions menu in the title bar, and in the menu when narrow", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        const dialog = await new NavDialog({}).initAsync();
        dialog.navigationSource = listSource([1, 2]);
        dialog.open(1);
        const stepper = stepperOf(dialog);
        expect(stepper.classList.contains("in-menu-when-narrow")).toBe(true);
        expect(stepper.nextElementSibling.classList.contains("actions-menu-button")).toBe(true);
        const items = Array.from(dialog.tb.domNode.querySelectorAll<HTMLElement>(".actions-menu-button .tool-item"))
            .filter(x => x.dataset.action === CommonActionKeys.PreviousRecord || x.dataset.action === CommonActionKeys.NextRecord);
        expect(items.map(x => x.textContent.trim())).toEqual(["Previous record", "Next record"]);
        dialog.destroy();
    });
});
