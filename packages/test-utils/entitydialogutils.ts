import { EntityDialog } from "@serenity-is/corelib";
import { vi } from "vitest";
import { waitForAjaxRequests } from "./waitutils";

export class EntityDialogWrapper<TDialog extends EntityDialog<any, any>> {
    constructor(public readonly actual: TDialog) {
        this.actual.init();
    }

    /**
     * Waits until the dialog is initialized, which a dialog that defers its initialization (see Widget.isDeferredInit) may
     * not be when it is wrapped, e.g. `const dialog = await new EntityDialogWrapper(new MyDialog()).initAsync()`.
     * @returns A promise of this wrapper.
     */
    async initAsync(): Promise<this> {
        await this.actual.initAsync();
        return this;
    }

    clickDeleteButton(): Promise<void> {
        var button = this.actual.element.findFirst(".delete-button");
        if (!button.length)
            throw "Delete button not found in the dialog!";
        if (button.hasClass("disabled"))
            throw "Delete button is disabled!";
        const spy = vi.spyOn(window, "confirm").mockReturnValue(true);
        button.click();
        spy.mockRestore();
        return waitForAjaxRequests();
    }

    clickSaveButton(): Promise<void> {
        var button = this.actual.element.findFirst(".save-and-close-button");
        if (!button.length)
            throw "Save button not found in the dialog!";
        if (button.hasClass("disabled"))
            throw "Save button is disabled!";
        button.click();
        return waitForAjaxRequests();
    }

    getTextInput(name: string) {
        var input = this.actual["byId"](name);
        if (!input.length)
            throw `getTextInput: Input with name ${name} is not found in the dialog!`;
        return input.val();
    }

    setTextInput(name: string, value: any) {
        var input = this.actual["byId"](name);
        if (!input.length)
            throw `setTextInput: Input with name ${name} is not found in the dialog!`;
        input.val(value).trigger("change");
    }

    waitForAjaxRequests(timeout: number = 10000): Promise<void> {
        return waitForAjaxRequests(timeout);
    }

    getForm<TForm>(type: { new(prefix: string): TForm }): TForm {
        return new type(this.actual.idPrefix);
    }
}