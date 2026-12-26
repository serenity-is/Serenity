import * as corelib from "@serenity-is/corelib";
import { mockAdmin } from "test-utils";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NoteDialog } from "../../Modules/Note/NoteDialog";
import { NotesEditor } from "../../Modules/Note/NotesEditor";

beforeAll(() => {
    mockAdmin();
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("NotesEditor", () => {
    it("stores and returns the note list value", async () => {
        const editor = await new NotesEditor({}).initAsync();
        const notes = [{ Text: "One" }];
        editor.value = notes;
        expect(editor.value).toEqual(notes);
        editor.value = null;
        expect(editor.value).toEqual([]);
        editor.destroy();
    });

    it("shows the formatted text of the notes, without what is not safe", async () => {
        const editor = await new NotesEditor({}).initAsync();
        editor.value = [{ Text: `<p style="text-align: center">a <em>b</em><script>c</script></p>` }, { Text: "plain" }, {}];
        const texts = Array.from(editor.domNode.querySelectorAll<HTMLElement>(".note-text"));
        expect(texts.map(x => x.textContent)).toEqual(["a b", "plain", ""]);
        expect(texts[0].querySelector("em").textContent).toBe("b");
        expect(texts[0].querySelector("p").style.textAlign).toBe("center");
        editor.destroy();
    });

    it("reads and writes edit values through property items", async () => {
        const editor = await new NotesEditor({}).initAsync();
        editor.value = [];
        const target: any = {};
        editor.getEditValue({ name: "NoteList" } as any, target);
        expect(target.NoteList).toEqual([]);

        editor.setEditValue({ NoteList: [{ Text: "Two" }] }, { name: "NoteList" } as any);
        expect(editor.value).toEqual([{ Text: "Two" }]);
        editor.destroy();
    });

    it("tracks the dirty flag", () => {
        const editor = new NotesEditor({});
        editor["set_isDirty"](true);
        expect(editor["get_isDirty"]()).toBe(true);
        editor.destroy();
    });

    it("opens a note dialog from the toolbar add button", async () => {
        const editor = new NotesEditor({});
        const addClick = vi.spyOn(editor as any, "addClick").mockImplementation(() => { });
        await vi.waitFor(() => expect(editor.element.findFirst(".add-button").length).toBeTruthy());
        editor.element.findFirst(".add-button").click();
        expect(addClick).toHaveBeenCalled();
        editor.destroy();
    });

    it("adds a new note through the note dialog", async () => {
        let captured: any;
        vi.spyOn(Object.getPrototypeOf(NoteDialog.prototype), "dialogOpen").mockImplementation(function (this: any) { captured = this; });
        const editor = await new NotesEditor({}).initAsync();
        const changed = vi.fn();
        editor.onChange = changed;
        editor["addClick"]();
        // the note dialog, whose dialogOpen is mocked, has its text editor once it is initialized
        await captured.initAsync();
        captured.text = "A new note";
        captured.okClick();
        expect(editor.value.length).toBe(1);
        expect(editor.value[0].Text).toBe("A new note");
        expect(changed).toHaveBeenCalled();
        editor.destroy();
    });

    it("ignores empty notes on add", async () => {
        let captured: any;
        vi.spyOn(Object.getPrototypeOf(NoteDialog.prototype), "dialogOpen").mockImplementation(function (this: any) { captured = this; });
        const editor = await new NotesEditor({}).initAsync();
        editor["addClick"]();
        // the note dialog, whose dialogOpen is mocked, has its text editor once it is initialized
        await captured.initAsync();
        captured.text = "   ";
        captured.okClick();
        expect(editor.value).toBeUndefined();
        editor.destroy();
    });

    it("edits an existing note through the note dialog", async () => {
        let captured: any;
        vi.spyOn(Object.getPrototypeOf(NoteDialog.prototype), "dialogOpen").mockImplementation(function (this: any) { captured = this; });
        const editor = await new NotesEditor({}).initAsync();
        editor.value = [{ Text: "Old" }];
        await editor["editClick"]({ preventDefault: vi.fn(), target: editor.domNode.querySelector(".note-date") });
        captured.text = "Updated";
        captured.okClick();
        expect(editor.value[0].Text).toBe("Updated");
        editor.destroy();
    });

    it("ignores empty notes on edit", async () => {
        let captured: any;
        vi.spyOn(Object.getPrototypeOf(NoteDialog.prototype), "dialogOpen").mockImplementation(function (this: any) { captured = this; });
        const editor = await new NotesEditor({}).initAsync();
        editor.value = [{ Text: "Old" }];
        await editor["editClick"]({ preventDefault: vi.fn(), target: editor.domNode.querySelector(".note-date") });
        captured.text = "   ";
        captured.okClick();
        expect(editor.value[0].Text).toBe("Old");
        editor.destroy();
    });

    it("gives the old text to a note dialog that defers its initialization", async () => {
        const defaultDeferInit = corelib.Widget.defaultDeferInit;
        corelib.Widget.defaultDeferInit = true;
        try {
            let captured: NoteDialog;
            vi.spyOn(Object.getPrototypeOf(NoteDialog.prototype), "dialogOpen").mockImplementation(function (this: any) { captured = this; });
            const editor = await new NotesEditor({}).initAsync();
            editor.value = [{ Text: "Old" }];
            await editor["editClick"]({ preventDefault: vi.fn(), target: editor.domNode.querySelector(".note-date") });
            expect(captured).toBeInstanceOf(NoteDialog);
            expect(captured.dialogTitle).toBe("Edit Note");
            expect(captured.text).toBe("Old");
            editor.destroy();
        }
        finally {
            corelib.Widget.defaultDeferInit = defaultDeferInit;
        }
    });

    it("deletes a note after confirmation", async () => {
        vi.spyOn(corelib, "confirmDialog").mockImplementation((_msg: any, onYes: any) => { onYes(); return null as any; });
        const editor = await new NotesEditor({}).initAsync();
        editor.value = [{ Text: "One" }, { Text: "Two" }, { Text: "Three" }];
        // the click is on the icon in the link
        editor.domNode.querySelectorAll<HTMLElement>(".note-delete i")[1].click();
        expect(editor.value.map(x => x.Text)).toEqual(["One", "Three"]);
        editor.destroy();
    });
});
