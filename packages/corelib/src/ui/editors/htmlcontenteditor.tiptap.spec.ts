// with the real tiptap of the assets package, as these are about what it keeps of a text
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { HtmlContentEditor } from "./htmlcontenteditor";

// @ts-ignore it has no types
import * as tiptapModule from "../../../../assets/src/tiptap/tiptap.bundle.mjs";

let previousModule: typeof HtmlContentEditor.tiptapModule;

beforeAll(() => {
    previousModule = HtmlContentEditor.tiptapModule;
    HtmlContentEditor.tiptapModule = tiptapModule as any;
    // jsdom has no layout, which the editor asks for when it scrolls
    Range.prototype.getClientRects ??= (() => []) as any;
    Range.prototype.getBoundingClientRect ??= (() => new DOMRect()) as any;
    (globalThis as any).DOMPurify = { sanitize: vi.fn((html: string) => html) };
    return () => {
        HtmlContentEditor.tiptapModule = previousModule;
        delete (globalThis as any).DOMPurify;
    };
});

afterEach(() => document.body.replaceChildren());

async function create(value?: string) {
    const editor = new HtmlContentEditor({ editorProvider: "tiptap", element: el => { document.body.append(el); } }).init();
    await vi.waitFor(() => expect(editor.domNode.dataset.editorProvider).toBe("tiptap"));
    if (value != null)
        editor.value = value;
    return { editor, tiptap: editor["tiptapEditor"] };
}

describe("HtmlContentEditor with tiptap", () => {
    it("keeps the images in a text that is edited later", async () => {
        const image = `<img src="data:image/png;base64,iVBORw0KGgo=">`;
        const { editor, tiptap } = await create("<p>hello</p>" + image);
        tiptap.commands.insertContentAt(1, "x");
        expect(editor.value).toBe("<p>xhello</p>" + image);
        editor.destroy();
    });

    it("can't undo that a value is set, but what is typed after it", async () => {
        const { editor, tiptap } = await create("<p>A</p>");
        expect(tiptap.can().undo()).toBe(false);
        tiptap.commands.insertContentAt(2, "1");
        editor.value = "<p>B</p>";
        expect(tiptap.can().undo()).toBe(false);
        tiptap.commands.undo();
        expect(editor.value).toBe("<p>B</p>");
        const undoButton = document.querySelector<HTMLButtonElement>(".btn-toolbar button");
        expect(undoButton.disabled).toBe(true);

        tiptap.commands.insertContentAt(2, "2");
        expect(editor.value).toBe("<p>B2</p>");
        expect(undoButton.disabled).toBe(false);
        tiptap.commands.undo();
        expect(editor.value).toBe("<p>B</p>");
        editor.destroy();
    });

    it("raises no change event when it becomes read-only", async () => {
        const { editor, tiptap } = await create("<p>A</p>");
        const changed = vi.fn();
        editor.domNode.addEventListener("change", changed);
        editor.set_readOnly(true);
        editor.set_readOnly(false);
        expect(changed).not.toHaveBeenCalled();
        tiptap.commands.insertContentAt(2, "1");
        expect(changed).toHaveBeenCalledOnce();
        expect(editor.domNode.value).toBe("<p>A1</p>");
        editor.destroy();
    });

    it("sanitizes a text once, however often its value is read", async () => {
        const { editor, tiptap } = await create("<p>A</p>");
        tiptap.commands.insertContentAt(2, "1");
        const sanitize = vi.mocked((globalThis as any).DOMPurify.sanitize);
        sanitize.mockClear();
        expect([editor.value, editor.value, editor.value]).toEqual(Array(3).fill("<p>A1</p>"));
        expect(sanitize).not.toHaveBeenCalled();
        editor.destroy();
    });

    it("waits for a pause while a large text is typed, but not when the user leaves it", async () => {
        const { editor, tiptap } = await create("<p>A</p>");
        const changed = vi.fn();
        editor.domNode.addEventListener("change", changed);
        editor["tiptapSyncTime"] = 100;
        tiptap.commands.insertContentAt(2, "1");
        tiptap.commands.insertContentAt(3, "2");
        expect(changed).not.toHaveBeenCalled();
        // the value is always the current one
        expect(editor.value).toBe("<p>A12</p>");
        editor["tiptapElement"].dispatchEvent(new Event("focusout"));
        expect(changed).toHaveBeenCalledOnce();
        expect(editor.domNode.value).toBe("<p>A12</p>");

        editor["tiptapSyncTime"] = 100;
        tiptap.commands.insertContentAt(4, "3");
        await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(2));
        expect(editor.domNode.value).toBe("<p>A123</p>");
        editor.destroy();
    });
});
