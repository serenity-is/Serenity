import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Dialog, htmlEditorIcons } from "../../base";
import { TiptapToolbar } from "./htmlcontenteditor-tiptap";
import { normalizeLinkUrl, setTiptapLink, tiptapLinkDialog } from "./htmlcontenteditor-tiptap-link";

function linkEditor(opt: { href?: string, empty?: boolean } = {}) {
    const calls: any[] = [];
    const chain: any = new Proxy({}, {
        get: (_, name: string) => (...args: any[]) => {
            if (name === "run") return true;
            calls.push([name, ...args]);
            return chain;
        }
    });
    const editor: any = {
        isEditable: true,
        isActive: (name: any) => name === "link" && opt.href != null,
        getAttributes: () => ({ href: opt.href }),
        can: () => ({ undo: () => true, redo: () => true, setLink: ({ href }: any) => !/^javascript:/i.test(href) }),
        chain: () => chain,
        commands: { focus: vi.fn() },
        extensionManager: { extensions: [] },
        on: vi.fn(),
        schema: { spec: { marks: new Map([["link", {}]]), nodes: new Map() } },
        state: { selection: { node: null, empty: opt.empty ?? true } }
    };
    return { calls, editor };
}

describe("normalizeLinkUrl", () => {
    it.each([
        ["serenity.is", "https://serenity.is"],
        [" www.serenity.is/docs?a=b#c ", "https://www.serenity.is/docs?a=b#c"],
        ["example.com:8080/x", "https://example.com:8080/x"],
        ["someone@example.com", "mailto:someone@example.com"],
        ["http://serenity.is", "http://serenity.is"],
        ["https://user@example.com", "https://user@example.com"],
        ["mailto:someone@example.com", "mailto:someone@example.com"],
        ["tel:+90123", "tel:+90123"],
        ["//cdn.example.com", "//cdn.example.com"],
        ["/Purchase/1", "/Purchase/1"],
        ["./page.html", "./page.html"],
        ["~/Content", "~/Content"],
        ["#top", "#top"],
        ["", ""],
        [null, ""]
    ])("%s => %s", (value, expected) => {
        expect(normalizeLinkUrl(value)).toBe(expected);
    });
});

describe("setTiptapLink", () => {
    it("makes the selected text a link", () => {
        const { calls, editor } = linkEditor({ empty: false });
        expect(setTiptapLink(editor, "serenity.is")).toBe(true);
        expect(calls).toEqual([["focus"], ["setLink", { href: "https://serenity.is" }]]);
    });

    it("changes the address of the whole link at the cursor", () => {
        const { calls, editor } = linkEditor({ href: "https://old.com" });
        expect(setTiptapLink(editor, "https://new.com")).toBe(true);
        expect(calls).toEqual([["focus"], ["extendMarkRange", "link"], ["setLink", { href: "https://new.com" }]]);
    });

    it("inserts the address when nothing is selected", () => {
        const { calls, editor } = linkEditor();
        expect(setTiptapLink(editor, " serenity.is ")).toBe(true);
        expect(calls).toEqual([["focus"], ["insertContent", {
            type: "text", text: "serenity.is", marks: [{ type: "link", attrs: { href: "https://serenity.is" } }]
        }], ["unsetMark", "link"]]);
    });

    it("rejects what is not an address", () => {
        const { calls, editor } = linkEditor();
        for (const x of ["", " ", "javascript:alert(1)", "two words"])
            expect(setTiptapLink(editor, x)).toBe(false);
        expect(calls).toEqual([]);
    });
});

describe("tiptapLinkDialog", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.runAllTimers();
        vi.useRealTimers();
        document.body.innerHTML = "";
    });

    const open = (editor: any) => {
        const dialog = tiptapLinkDialog(editor);
        const content = dialog.getContentNode();
        const buttons = Array.from(dialog.getFooterNode().querySelectorAll<HTMLElement>("button"));
        return { dialog, input: content.querySelector("input"), error: content.querySelector(".invalid-feedback"), buttons };
    };

    it("adds a link with Enter, and gives the focus back to the editor", () => {
        const { calls, editor } = linkEditor({ empty: false });
        const { dialog, input, buttons } = open(editor);
        expect(input.value).toBe("");
        expect(buttons.length).toBe(2);
        input.value = "serenity.is";
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        expect(calls).toContainEqual(["setLink", { href: "https://serenity.is" }]);
        expect(dialog.result).toBe("ok");
        expect(editor.commands.focus).toHaveBeenCalled();
    });

    it("changes nothing when the editor becomes read only or is destroyed while it is open", () => {
        for (const change of [{ isEditable: false }, { isDestroyed: true }]) {
            for (const index of [0, 1]) {
                const { calls, editor } = linkEditor({ href: "https://old.com" });
                const { dialog, input, buttons } = open(editor);
                Object.assign(editor, change);
                input.value = "serenity.is";
                buttons[index].click();
                expect(dialog.result).toBe(["ok", "remove"][index]);
                expect(calls).toEqual([]);
                expect(editor.commands.focus).not.toHaveBeenCalled();
            }
        }
    });

    it("stays open with an error for an address that is not valid, until it is edited", () => {
        const { calls, editor } = linkEditor();
        const { dialog, input, error, buttons } = open(editor);
        input.value = "javascript:alert(1)";
        buttons[0].click();
        expect(calls).toEqual([]);
        expect(dialog.result).toBeFalsy();
        expect(input.classList.contains("is-invalid")).toBe(true);
        expect(error.textContent).toBeTruthy();
        input.dispatchEvent(new Event("input"));
        expect(input.classList.contains("is-invalid")).toBe(false);
        expect(error.textContent).toBe("");
        dialog.close();
    });

    it("shows the address of the link at the cursor, and removes the link", () => {
        for (const clear of [false, true]) {
            const { calls, editor } = linkEditor({ href: "https://serenity.is" });
            const { input, buttons } = open(editor);
            expect(input.value).toBe("https://serenity.is");
            expect(buttons.length).toBe(3);
            if (clear) {
                input.value = "";
                buttons[0].click();
            }
            else
                buttons[1].click();
            expect(calls).toEqual([["focus"], ["extendMarkRange", "link"], ["unsetLink"]]);
        }
    });

    it("does nothing without an address, or when it is cancelled", () => {
        const { calls, editor } = linkEditor();
        open(editor).buttons[0].click();
        const { input, buttons } = open(editor);
        input.value = "serenity.is";
        buttons[1].click();
        expect(calls).toEqual([]);
    });

    it("does not focus an editor that is destroyed meanwhile", () => {
        const { editor } = linkEditor();
        const { dialog } = open(editor);
        editor.isDestroyed = true;
        dialog.close();
        expect(editor.commands.focus).not.toHaveBeenCalled();
    });
});

describe("the link button of the Tiptap toolbar", () => {
    const button = (toolbar: HTMLElement) => toolbar.querySelector(`.${htmlEditorIcons.link.split(" ").pop()}`).closest("button");

    it("opens the dialog, and is active on a link", () => {
        const { editor } = linkEditor({ href: "https://serenity.is" });
        const toolbar = TiptapToolbar({ editor }) as HTMLElement;
        expect(button(toolbar).hidden).toBe(false);
        expect(button(toolbar).classList.contains("active")).toBe(true);
        button(toolbar).click();
        const body = document.querySelector<HTMLElement>(".s-TiptapLinkDialog .panel-body, .s-TiptapLinkDialog.panel-body, .s-TiptapLinkDialog");
        expect(body).toBeTruthy();
        Dialog.getInstance(body.querySelector("input")).close();
        document.body.innerHTML = "";
    });

    it("is hidden with the link option, and in an editor without links", () => {
        const { editor } = linkEditor();
        expect(button(TiptapToolbar({ editor, hidden: { link: true } }) as HTMLElement).hidden).toBe(true);
        editor.schema.spec.marks.clear();
        expect(button(TiptapToolbar({ editor }) as HTMLElement).hidden).toBe(true);
    });
});
