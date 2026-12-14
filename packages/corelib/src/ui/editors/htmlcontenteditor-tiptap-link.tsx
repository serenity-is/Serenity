import { cancelDialogButton, Dialog, FormValidationTexts, HtmlContentEditorTexts, okDialogButton, type DialogButton } from "../../base";

/**
 * Returns the address of a link for what a user types, e.g. `https://serenity.is` for `serenity.is`, and
 * `mailto:someone@example.com` for an email address. Others, e.g. `/page`, `#top` and `tel:123`, are returned as they are.
 */
export function normalizeLinkUrl(value: string): string {
    const url = value?.trim() ?? "";

    if (/^[^\s@/:?#]+@[^\s@/:?#]+\.[^\s@/:?#]+$/.test(url))
        return "mailto:" + url;

    // a host name with at least one dot, and not ./page
    if (/^[^\s@/:?#.]+(\.[^\s@/:?#.]+)+(:\d+)?([/?#]|$)/.test(url))
        return "https://" + url;

    return url;
}

/**
 * Sets the address of the link at the cursor, or makes the selected text a link. Without both, it inserts the address as
 * the text of a new link.
 * @returns false when the address is not a valid one, e.g. `javascript:...`
 */
export function setTiptapLink(editor: any, value: string): boolean {
    const href = normalizeLinkUrl(value);
    if (!href || /\s/.test(href) || !editor.can().setLink({ href }))
        return false;

    const chain = editor.chain().focus();
    if (editor.isActive("link"))
        return chain.extendMarkRange("link").setLink({ href }).run();

    if (!editor.state.selection.empty)
        return chain.setLink({ href }).run();

    // what is typed after it is not a part of the link
    return chain.insertContent({ type: "text", text: value.trim(), marks: [{ type: "link", attrs: { href } }] })
        .unsetMark("link").run();
}

/** Opens a dialog to add a link, or to change or remove the one at the cursor. */
export function tiptapLinkDialog(editor: any): Dialog {
    const active = editor.isActive("link");
    const input = <input type="text" inputmode="url" class="form-control" placeholder="https://" spellcheck={false}
        autocomplete="off" aria-label={HtmlContentEditorTexts.Hyperlink} /> as HTMLInputElement;
    input.value = (active && editor.getAttributes("link").href) || "";
    const error = <div class="invalid-feedback" role="alert" /> as HTMLElement;

    const showError = (show: boolean) => {
        input.classList.toggle("is-invalid", show);
        error.textContent = show ? FormValidationTexts.Url : "";
    };

    // the editor can become read only, or be destroyed while the dialog is open
    const canEdit = () => !editor.isDestroyed && editor.isEditable;

    const remove = () => {
        canEdit() && editor.chain().focus().extendMarkRange("link").unsetLink().run();
    };

    const buttons: DialogButton[] = [okDialogButton({
        cssClass: "btn-primary",
        click: () => {
            if (!canEdit())
                return;
            if (!input.value.trim()) {
                active && remove();
                return;
            }
            if (!setTiptapLink(editor, input.value)) {
                showError(true);
                input.focus();
                return false;
            }
        }
    })];
    if (active)
        buttons.push({ text: HtmlContentEditorTexts.RemoveHyperlink, cssClass: "btn-outline-danger", result: "remove", click: remove });
    buttons.push(cancelDialogButton());

    const dialog = new Dialog({
        title: HtmlContentEditorTexts.Hyperlink,
        dialogClass: "s-TiptapLinkDialog",
        element: el => el.append(input, error),
        size: "md",
        fullScreen: null,
        buttons,
        onOpen: () => {
            input.focus();
            input.select();
        },
        onClose: () => {
            canEdit() && editor.commands.focus();
        }
    });

    input.addEventListener("input", () => showError(false));
    input.addEventListener("keydown", e => {
        if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            dialog.getFooterNode()?.querySelector<HTMLElement>("button")?.click();
        }
    });

    return dialog;
}
