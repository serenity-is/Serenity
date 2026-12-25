import { afterEach, describe, expect, it, vi } from "vitest";
import { EnumTypeRegistry } from "../../types/enumtyperegistry";
import { SubDialogHelper } from "../helpers/subdialoghelper";
import { ComboboxEditor } from "./comboboxeditor";
import { DateTimeEditor } from "./datetimeeditor";
import { RadioButtonEditor } from "./radiobuttoneditor";

afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

describe("DateTimeEditor", () => {
    it("has no value for a text that is not a date", () => {
        for (const seconds of [false, true]) {
            const editor = new DateTimeEditor({ element: el => document.body.append(el), seconds });
            editor.domNode.value = "abc";
            expect(editor.value).toBeNull();
            editor.destroy();
        }
    });

    it("checks the limits for what the now button sets", () => {
        const editor = new DateTimeEditor({ element: el => document.body.append(el), maxValue: "2020-01-01" });
        editor.setToNow();
        expect((editor as any).lastSetValue).toBeNull();
        expect((editor as any).validateMinMax()).toBeTruthy();
        editor.destroy();
    });
});

describe("RadioButtonEditor", () => {
    it("doesn't fail when its enum comes after it is destroyed", async () => {
        let resolve: (x: any) => void;
        const enumType = new Promise<any>(r => resolve = r);
        vi.spyOn(EnumTypeRegistry, "getOrLoad").mockReturnValue(enumType as any);
        const editor = new RadioButtonEditor({ enumKey: "Test.Late" });
        const then = vi.spyOn(editor as any, "getEnumValues");
        editor.destroy();
        resolve({ A: 1, 1: "A" });
        await enumType;
        expect(then).not.toHaveBeenCalled();
    });
});

describe("ComboboxEditor", () => {
    class TestCombo extends ComboboxEditor<any, any> { }

    function openDialog(combo: TestCombo) {
        let handler: (e: any) => void;
        vi.spyOn(SubDialogHelper, "bindToDataChange").mockImplementation(((_d: any, _o: any, h: any) => { handler = h; }) as any);
        const dialog = { load: vi.fn(), dialogOpen: vi.fn() };
        vi.spyOn(combo as any, "createEditDialog").mockImplementation((callback: any) => callback(dialog));
        vi.spyOn(combo as any, "updateItems").mockImplementation(() => { });
        (combo as any).inplaceCreateClick(new Event("click"));
        return (operationType: string, entityId: any) => handler({ operationType, entityId });
    }

    it("keeps a value that is picked while the dialog of another one is saved", () => {
        const combo = new TestCombo({});
        combo.items = ["1", "2", "3"].map(id => ({ id, text: id }));
        combo.value = "1";
        const changed = openDialog(combo);
        changed("update", 1);
        expect(combo.value).toBe("1");
        combo.value = "2";
        changed("update", 1);
        expect(combo.value).toBe("2");
        changed("delete", 1);
        expect(combo.value).toBe("2");
        combo.destroy();
    });

    it("selects the record that is created, also after it is saved twice", () => {
        const combo = new TestCombo({});
        combo.items = ["1", "7"].map(id => ({ id, text: id }));
        const changed = openDialog(combo);
        changed("create", 7);
        expect(combo.value).toBe("7");
        changed("update", 7);
        expect(combo.value).toBe("7");
        changed("delete", 7);
        expect(combo.value || null).toBeNull();
        combo.destroy();
    });

    it("keeps own values apart that differ only by case", async () => {
        class OwnValues extends ComboboxEditor<any, any> {
            protected override isAutoComplete() { return true; }
            protected override isMultiple() { return true; }
            protected override hasAsyncSource() { return true; }
            protected override async asyncSearch() { return { items: [{ id: "abc", text: "abc" }], more: false }; }
            protected override itemId(x: any) { return x.id; }
            protected override itemText(x: any) { return x.text; }
            ids(idList: string[]) { return this.getComboboxOptions().search({ idList, initSelection: true } as any) as PromiseLike<any>; }
        }
        const combo = new OwnValues({});
        expect((await combo.ids(["abc", "ABC"])).items.map((x: any) => x.id)).toEqual(["abc", "ABC"]);
        // the server may write an ID in another way
        expect((await combo.ids(["ABC"])).items.map((x: any) => x.id)).toEqual(["abc"]);
        combo.destroy();
    });
});
