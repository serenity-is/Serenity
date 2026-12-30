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
    it("is updated alone when the records of the source change, as the dialog shows or hides the others itself", async () => {
        class HidingDialog extends NavDialog {
            override updateInterface() {
                super.updateInterface();
                this.cloneButton.show();
                this.saveAndCloseButton.hide();
            }
            get clone() { return this.cloneButton.getNode() as HTMLElement; }
            get saveNode() { return this.saveAndCloseButton.getNode() as HTMLElement; }
        }
        const dialog = await new HidingDialog({}).initAsync();
        const source = listSource([1, 2]);
        dialog.navigationSource = source;
        dialog.open(2);
        expect(stepperOf(dialog).textContent).toContain("2 of 2");
        source.ids.unshift(0);
        source.handlers.forEach(x => x());
        expect(stepperOf(dialog).textContent).toContain("3 of 3");
        expect(isHidden(dialog.clone)).toBe(false);
        expect(isHidden(dialog.saveNode)).toBe(true);
        dialog.destroy();
    });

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

    describe("save and next", () => {
        const itemOf = (dialog: NavDialog) => dialog.tb.domNode.querySelector<HTMLElement>(".save-and-close-button .tool-item.save-and-next-button");
        const mockSave = (dialog: NavDialog) => vi.spyOn(dialog as any, "save")
            .mockImplementation((cb: any) => { cb({ EntityId: dialog.entityId }); return Promise.resolve({}); });

        afterEach(() => {
            EntityDialog.defaultOptions.saveSplitButton = null;
        });

        it("is an item of the split save button while the record has one after it in the source", async () => {
            EntityDialog.defaultOptions.saveSplitButton = true;
            const dialog = await new NavDialog({}).initAsync();
            // without a source
            dialog.open(1);
            expect(itemOf(dialog)).not.toBeNull();
            expect(isHidden(itemOf(dialog))).toBe(true);

            const source = listSource([1, 2, 3]);
            dialog.navigationSource = source;
            expect(isHidden(itemOf(dialog))).toBe(false);
            expect(itemOf(dialog).dataset.action).toBe(CommonActionKeys.SaveAndNext);

            // the last record, and a new one
            dialog.open(3);
            expect(isHidden(itemOf(dialog))).toBe(true);
            dialog.open(null);
            expect(isHidden(itemOf(dialog))).toBe(true);

            // the list changes
            dialog.open(3);
            source.ids = [1, 2, 3, 4];
            source.handlers.forEach(x => x());
            expect(isHidden(itemOf(dialog))).toBe(false);
            dialog.destroy();
        });

        it("is not there without the split save button, or when the dialog tells so", async () => {
            const plain = await new NavDialog({}).initAsync();
            plain.navigationSource = listSource([1, 2, 3]);
            plain.open(1);
            expect(plain.tb.domNode.querySelector(".save-and-next-button")).toBeNull();
            plain.destroy();

            EntityDialog.defaultOptions.saveSplitButton = true;
            class NoNextDialog extends NavDialog {
                protected override canSaveAndNext() { return false; }
            }
            const dialog = await new NoNextDialog({}).initAsync();
            dialog.navigationSource = listSource([1, 2, 3]);
            dialog.open(1);
            expect(isHidden(itemOf(dialog))).toBe(true);
            // the stepper is still there
            expect(isHidden(stepperOf(dialog))).toBe(false);
            dialog.destroy();
        });

        it("saves the record and then loads the next one", async () => {
            EntityDialog.defaultOptions.saveSplitButton = true;
            const dialog = await new NavDialog({}).initAsync();
            dialog.navigationSource = listSource([1, 2, 3]);
            dialog.open(1);
            const save = mockSave(dialog);

            itemOf(dialog).click();
            await flush();
            await flush();
            expect(save).toHaveBeenCalledTimes(1);
            expect(save.mock.calls[0][1]).toBe("save-and-next");
            expect(dialog.loaded).toEqual([2]);
            expect(dialog.entityId).toBe(2);
            dialog.destroy();
        });

        it("stays on the record when it is not saved", async () => {
            EntityDialog.defaultOptions.saveSplitButton = true;
            const dialog = await new NavDialog({}).initAsync();
            dialog.navigationSource = listSource([1, 2, 3]);
            dialog.open(1);
            // e.g. the form is not valid
            const save = vi.spyOn(dialog as any, "save").mockImplementation(() => false);

            itemOf(dialog).click();
            await flush();
            await flush();
            expect(save).toHaveBeenCalledTimes(1);
            expect(dialog.loaded).toEqual([]);
            expect(dialog.entityId).toBe(1);
            dialog.destroy();
        });

        it("goes to the one that took its place when the saved record left the list", async () => {
            EntityDialog.defaultOptions.saveSplitButton = true;
            const dialog = await new NavDialog({}).initAsync();
            const source = listSource([1, 2, 3]);
            dialog.navigationSource = source;
            dialog.open(2);
            // the save takes it out of the list, e.g. as it does not match the filter of the grid any more
            vi.spyOn(dialog as any, "save").mockImplementation((cb: any) => {
                source.ids = [1, 3];
                cb({ EntityId: 2 });
                return Promise.resolve({});
            });

            itemOf(dialog).click();
            await flush();
            await flush();
            expect(dialog.loaded).toEqual([3]);
            dialog.destroy();
        });

        it("reads the saved record again when there is no next one any more, or it can't be loaded", async () => {
            EntityDialog.defaultOptions.saveSplitButton = true;
            const dialog = await new NavDialog({}).initAsync();
            const source = listSource([1, 2, 3]);
            dialog.navigationSource = source;
            dialog.open(2);
            // the next one is deleted by someone else in the meantime
            vi.spyOn(dialog as any, "save").mockImplementation((cb: any) => {
                source.ids = [1, 2];
                cb({ EntityId: 2 });
                return Promise.resolve({});
            });

            itemOf(dialog).click();
            await flush();
            await flush();
            // so that what is edited next is compared with what is saved
            expect(dialog.loaded).toEqual([2]);
            expect(dialog.entityId).toBe(2);

            // the next one fails to load
            class FailingDialog extends NavDialog {
                override loadById(id: any, callback?: (response: any) => void, fail?: () => void): PromiseLike<any> {
                    if (id === 2) {
                        this.loaded.push("failed " + id);
                        fail?.();
                        return Promise.resolve(null);
                    }
                    return super.loadById(id, callback);
                }
            }
            const failing = await new FailingDialog({}).initAsync();
            failing.navigationSource = listSource([1, 2, 3]);
            failing.open(1);
            mockSave(failing);
            itemOf(failing).click();
            await flush();
            await flush();
            expect(failing.loaded).toEqual(["failed 2", 1]);
            expect(failing.entityId).toBe(1);
            // and the stepper works again
            failing.navigateRecord(1);
            await flush();
            expect(failing.loaded).toEqual(["failed 2", 1, "failed 2"]);
            dialog.destroy();
            failing.destroy();
        });
    });
});
