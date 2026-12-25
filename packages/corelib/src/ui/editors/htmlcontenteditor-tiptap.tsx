import { type Computed, type PropValue, useUpdatableComputed } from "@serenity-is/domwise";
import { faIcon, HtmlContentEditorTexts, htmlEditorIcons } from "../../base";
import { tiptapLinkDialog } from "./htmlcontenteditor-tiptap-link";

/* To avoid importing tiptap dependencies in corelib, we define minimal interfaces here. */
export interface TiptapModule {
    Editor: any;
    [key: string]: any;
}

function TiptapButton(props: {
    title: string,
    active?: PropValue<boolean>,
    icon: string,
    onClick?: () => void,
    hidden?: PropValue<boolean>,
    disabled?: PropValue<boolean>
}) {
    return (
        <button class={{ "btn btn-link": true, active: props.active }} hidden={props.hidden} disabled={props.disabled}
            title={props.title} type="button" tabindex="-1" onClick={e => {
                e.preventDefault();
                props.onClick();
            }}>
            <i class={props.icon}></i>
        </button>
    );
}

interface TiptapEditorArgs {
    element: HTMLElement;
    extensions: any[];
    content?: string;
    editable?: boolean;
    textDirection?: "ltr" | "rtl" | "auto";
    injectCss?: boolean;
    injectNonce?: string;
    editorProps?: any;
    parseOptions?: any;
}

interface TiptapEditorChain {
    focus: () => TiptapEditorChain,
    insertContentAt: (pos: number, content: any) => TiptapEditorChain,
    setTextAlign: (align: TextAlign) => TiptapEditorChain,
    toggleTextAlign: (align: TextAlign) => TiptapEditorChain,
    toggleMark: (mark: string) => TiptapEditorChain,
    toggleBulletList: () => TiptapEditorChain,
    toggleOrderedList: () => TiptapEditorChain,
    undo: () => TiptapEditorChain,
    redo: () => TiptapEditorChain,
    run: () => boolean
}

interface TiptapEditor {
    isActive: (name: string | { [key: string]: any }) => boolean,
    isEditable: boolean,
    can: () => {
        [command: string]: (arg?: any) => boolean;
    },
    chain: () => TiptapEditorChain,
    extensionManager: {
        extensions: Array<{ name: string }>;
    };
    on: (event: string, callback: () => void) => void;
    off: (event: string, callback: () => void) => void;
    destroy: () => void;
    getJSON: () => any;
    getHTML: () => string;
    schema: {
        spec: {
            marks: Map<string, any>;
            nodes: Map<string, any>;
        }
    },
    state: {
        selection: {
            node: any;
            empty: boolean;
        }
    }
}

type Editor = TiptapEditor;

interface StarterKitOptions {
    blockquote?: object | false;
    bold?: object | false;
    bulletList?: object | false;
    code?: object | false;
    codeBlock?: object | false;
    document?: false;
    dropcursor?: object | false;
    gapcursor?: false;
    hardBreak?: object | false;
    heading?: object | false;
    undoRedo?: object | false;
    horizontalRule?: object | false;
    italic?: object | false;
    listItem?: object | false;
    listKeymap?: object | false;
    link?: object | false;
    orderedList?: object | false;
    paragraph?: object | false;
    strike?: object | false;
    text?: object | false;
    underline?: object | false;
    trailingNode?: object | false;
}

export interface TiptapToolbarHiddenOption {
    alignment?: boolean;
    alignmentJustify?: boolean;
    blockquote?: boolean;
    boldItalicUnderline?: boolean;
    inlineCode?: boolean;
    headings?: boolean;
    image?: boolean;
    link?: boolean;
    listOptions?: boolean;
    strike?: boolean;
    superSubScript?: boolean;
    undoRedo?: boolean;
}

export function TiptapToolbar(props: {
    editor: TiptapEditor;
    hidden?: TiptapToolbarHiddenOption;
}) {
    const hidden = props?.hidden ?? {};
    const editor = props.editor;

    const { computed, update } = useUpdatableComputed();

    editor.on('transaction', update);

    // there is no transaction when it becomes read only or editable
    let editable = isEditable(editor);
    editor.on('update', () => {
        if (editable !== isEditable(editor)) {
            editable = !editable;
            update();
        }
    });

    const boldItalicUnderlineStrike = (["bold", "italic", "underline", "strike"] as Mark[]);
    const superSubScriptCode = (["superscript", "subscript", "code"] as Mark[]);
    const lists = (["bulletList", "orderedList"] as List[]);
    const alignment = (["left", "center", "right", "justify"] as TextAlign[]);

    const hiddenUndoRedo = computed(() => hidden.undoRedo || !isEditable(editor));

    const hiddenMark: Record<Mark, Computed<boolean>> = {
        bold: computed(() => hidden.boldItalicUnderline || !showMark(editor, "bold")),
        italic: computed(() => hidden.boldItalicUnderline || !showMark(editor, "italic")),
        underline: computed(() => hidden.boldItalicUnderline || !showMark(editor, "underline")),
        strike: computed(() => hidden.strike || !showMark(editor, "strike")),
        code: computed(() => hidden.inlineCode || !showMark(editor, "code")),
        superscript: computed(() => hidden.superSubScript || !showMark(editor, "superscript")),
        subscript: computed(() => hidden.superSubScript || !showMark(editor, "subscript"))
    };

    const hiddenList: Record<List, Computed<boolean>> = {
        bulletList: computed(() => hidden.listOptions || !showList(editor, "bulletList")),
        orderedList: computed(() => hidden.listOptions || !showList(editor, "orderedList"))
    };

    const hiddenLeftCenterRight = computed(() => hidden.alignment || !showTextAlign(editor));
    const hiddenJustify = computed(() => hiddenLeftCenterRight.value || hidden.alignmentJustify);
    const hiddenBoldItalicUnderlineStrike = computed(() => boldItalicUnderlineStrike.every(key => hiddenMark[key].value));
    const hiddenSuperSubScriptCode = computed(() => superSubScriptCode.every(key => hiddenMark[key].value));
    const hiddenLists = computed(() => lists.every(key => hiddenList[key].value));
    const hiddenLink = computed(() => hidden.link || !isEditable(editor) || !isMarkInSchema("link", editor));
    const hiddenAlignmentAll = computed(() => hiddenLeftCenterRight.value && hiddenJustify.value);

    return (
        <div role="toolbar" title="toolbar" data-variant="fixed" class="btn-toolbar">
            <div class="btn-group" hidden={hiddenUndoRedo}>
                {(["undo", "redo"] as UndoRedoAction[]).map(key =>
                    <TiptapButton title={undoRedoText(key)} icon={undoRedoIcons(key)}
                        disabled={computed(() => !canUndoRedo(editor, key))}
                        hidden={hiddenUndoRedo}
                        onClick={() => execUndoRedo(editor, key)} />
                )}
            </div>

            <div class="btn-group" hidden={hiddenBoldItalicUnderlineStrike}>
                {boldItalicUnderlineStrike.map(key =>
                    <TiptapButton title={markText(key)} icon={markIcons(key)}
                        active={computed(() => isMarkActive(editor, key))}
                        disabled={computed(() => !canToggleMark(editor, key))}
                        hidden={hiddenMark[key]}
                        onClick={() => toggleMark(editor, key)} />
                )}
            </div>

            <div class="btn-group" hidden={hiddenSuperSubScriptCode}>
                {superSubScriptCode.map(key =>
                    <TiptapButton title={markText(key)} icon={markIcons(key)}
                        active={computed(() => isMarkActive(editor, key))}
                        disabled={computed(() => !canToggleMark(editor, key))}
                        hidden={hiddenMark[key]}
                        onClick={() => toggleMark(editor, key)} />
                )}
            </div>

            <div class="btn-group" hidden={hiddenLists}>
                {lists.map(key =>
                    <TiptapButton title={listText(key)} icon={htmlEditorIcons[key]}
                        active={computed(() => isListActive(editor, key))}
                        disabled={computed(() => !canToggleList(editor, key))}
                        hidden={hiddenList[key]}
                        onClick={() => toggleList(editor, key)} />
                )}
            </div>

            <div class="btn-group" hidden={hiddenLink}>
                <TiptapButton title={HtmlContentEditorTexts.Hyperlink} icon={htmlEditorIcons.link}
                    active={computed(() => isEditable(editor) && editor.isActive("link"))}
                    disabled={computed(() => !canSetLink(editor))}
                    hidden={hiddenLink}
                    onClick={() => canSetLink(editor) && tiptapLinkDialog(editor)} />
            </div>

            <div class="btn-group" hidden={hiddenAlignmentAll}>
                {alignment.map(key =>
                    <TiptapButton title={textAlignText(key)} icon={textAlignIcons(key)}
                        active={computed(() => isTextAlignActive(editor, key))}
                        disabled={computed(() => !canSetTextAlign(editor, key))}
                        hidden={key === "justify" ? hiddenJustify : hiddenLeftCenterRight}
                        onClick={() => {
                            if (isTextAlignActive(editor, key) && editor.chain().toggleTextAlign) {
                                editor.chain().focus().toggleTextAlign(key).run();
                            }
                            else {
                                setTextAlign(editor, key);
                            }
                        }} />)}
            </div>

            {/* todo add more buttons like below
            <div class="btn-group" hidden={hidden.headings && hidden.blockquote}>
                <TiptapButton title={HtmlContentEditorTexts.FormatTextAsHeading} icon={faIcon("heading")} hidden={hidden.headings || !isNodeInSchema("heading", editor)} />
                <TiptapButton title={HtmlContentEditorTexts.Blockquote} icon={faIcon("quote-right")} hidden={hidden.blockquote || !isNodeInSchema("blockquote", editor)} />
            </div>
            <button class="btn btn-outline-secondary" title="Add image" type="button" tabindex="-1">
                <i class={faIcon("image")}></i>
            </button>
            */}
        </div>)
}

// most of the following functions are adapted from https://github.com/ueberdosis/tiptap-ui-components

function isExtensionAvailable(editor: TiptapEditor, extensionNames: string | string[]): boolean {
    if (!editor) return false;
    const names = Array.isArray(extensionNames) ? extensionNames : [extensionNames];
    return names.some((name) => editor.extensionManager.extensions.some((ext) => ext.name === name));
}

const isMarkInSchema = (markName: string, editor: TiptapEditor): boolean => {
    if (!editor?.schema) return false;
    return editor.schema.spec.marks.get(markName) !== undefined;
}

const isNodeInSchema = (nodeName: string, editor: TiptapEditor): boolean => {
    if (!editor?.schema) return false;
    return editor.schema.spec.nodes.get(nodeName) !== undefined;
}

function isNodeTypeSelected(editor: TiptapEditor, types: string[] = []): boolean {
    if (!editor || !editor.state.selection) return false

    const { state } = editor
    const { selection } = state

    if (selection.empty) return false

    if (selection.node?.type?.name) {
        const node = selection.node;
        return node ? types.includes(node.type.name) : false
    }

    return false
}

type UndoRedoAction = "undo" | "redo"

// the texts are read when a toolbar is rendered, as the page may load the local texts after this script
const undoRedoText = (key: UndoRedoAction): string => HtmlContentEditorTexts[({
    undo: "Undo", redo: "Redo"
} as const)[key]];

const undoRedoIcons = (key: UndoRedoAction): string => htmlEditorIcons[key];

function isEditable(editor: Editor): boolean {
    return !!(editor && editor.isEditable);
}

function canUndoRedo(editor: Editor, action: UndoRedoAction): boolean {
    if (!isEditable(editor) || isNodeTypeSelected(editor, ["image"])) return false;
    return action === "undo" ? editor.can().undo() : editor.can().redo();
}

function execUndoRedo(editor: Editor, action: UndoRedoAction): boolean {
    if (!isEditable(editor) || !canUndoRedo(editor, action)) return false;
    const chain = editor.chain().focus();
    return action === "undo" ? chain.undo().run() : chain.redo().run();
}

type Mark = "bold" | "italic" | "strike" | "code" | "underline" | "superscript" | "subscript"

const markText = (key: Mark): string => HtmlContentEditorTexts[({
    bold: "Bold", italic: "Italic", strike: "StrikeThrough", code: "InlineCode", underline: "Underline",
    superscript: "Superscript", subscript: "Subscript"
} as const)[key]];

const markIcons = (key: Mark): string => htmlEditorIcons[key];

function canToggleMark(editor: Editor, type: Mark): boolean {
    if (!isEditable(editor) || !isMarkInSchema(type, editor) || isNodeTypeSelected(editor, ["image"])) return false;
    return editor.can().toggleMark(type);
}

function isMarkActive(editor: Editor, type: Mark): boolean {
    if (!isEditable(editor)) return false;
    return editor.isActive(type);
}

function toggleMark(editor: Editor, type: Mark): boolean {
    if (!isEditable(editor) || !canToggleMark(editor, type)) return false;
    return editor.chain().focus().toggleMark(type).run();
}

function showMark(editor: Editor, type: Mark): boolean {
    return isEditable(editor) && isMarkInSchema(type, editor);
}

type List = "bulletList" | "orderedList"

const listText = (key: List): string => HtmlContentEditorTexts[({
    bulletList: "UnorderedList", orderedList: "OrderedList"
} as const)[key]];

const listCommand = (key: List) => key === "bulletList" ? "toggleBulletList" : "toggleOrderedList";

function canToggleList(editor: Editor, key: List): boolean {
    if (!isEditable(editor) || !isNodeInSchema(key, editor) || isNodeTypeSelected(editor, ["image"])) return false;
    return editor.can()[listCommand(key)]();
}

function isListActive(editor: Editor, key: List): boolean {
    if (!isEditable(editor)) return false;
    return editor.isActive(key);
}

function toggleList(editor: Editor, key: List): boolean {
    if (!isEditable(editor) || !canToggleList(editor, key)) return false;
    return editor.chain().focus()[listCommand(key)]().run();
}

function showList(editor: Editor, key: List): boolean {
    return isEditable(editor) && isNodeInSchema(key, editor);
}

function canSetLink(editor: Editor): boolean {
    if (!isEditable(editor) || !isMarkInSchema("link", editor) || isNodeTypeSelected(editor, ["image"])) return false;
    return editor.can().setLink({ href: "https://serenity.is" });
}

type TextAlign = "left" | "center" | "right" | "justify"

const textAlignText = (key: TextAlign): string => HtmlContentEditorTexts[({
    left: "AlignLeft", center: "AlignCenter", right: "AlignRight", justify: "AlignJustify"
} as const)[key]];

const textAlignIcons = (key: TextAlign): string => htmlEditorIcons[({
    left: "alignLeft", center: "alignCenter", right: "alignRight", justify: "alignJustify"
} as const)[key]];

function canSetTextAlign(editor: TiptapEditor, align: TextAlign): boolean {
    if (!isEditable(editor)) return false;
    if (!isExtensionAvailable(editor, "textAlign") || isNodeTypeSelected(editor, ["image", "horizontalRule"])) return false;
    return editor.can().setTextAlign(align);
}

function hasSetTextAlign(commands: any): boolean {
    return "setTextAlign" in commands;
}

function isTextAlignActive(editor: TiptapEditor, align: TextAlign): boolean {
    if (!isEditable(editor)) return false;
    return editor.isActive({ textAlign: align });
}

function setTextAlign(editor: TiptapEditor, align: TextAlign): boolean {
    if (!isEditable(editor) || !canSetTextAlign(editor, align)) return false;
    const chain = editor.chain().focus();
    if (hasSetTextAlign(chain)) return chain.setTextAlign(align).run();
    return false;
}

function showTextAlign(editor: TiptapEditor): boolean {
    return isEditable(editor) && isExtensionAvailable(editor, "textAlign");
}

/** Whether a node without any content is empty, like a paragraph, and not something to see, like an image or a line. */
const isEmptyNode = (node: any): boolean => !node.content &&
    (!node.type || ["doc", "paragraph", "heading", "codeBlock"].includes(node.type));

export function isTiptapContentEmpty(content: any): boolean {
    if (content == null) return true;
    if (typeof content === 'string') return content === '';
    if (Array.isArray(content)) return content.every(item => isTiptapContentEmpty(item));
    return content.content ? content.content.every(isEmptyNode) : isEmptyNode(content);
}

export function getTiptapContent(editor: TiptapEditor): string {
    if (isTiptapContentEmpty(editor.getJSON())) return '';
    // the empty paragraph tiptap adds by itself after a list, a table etc. at the end, e.g. once the editor is clicked
    return editor.getHTML().replace(/(?<!<\/p>)<p><\/p>$/, '');
}

/**
 * Clears what can be undone, after a value is set, as an undo would bring back the text of the record that was loaded before.
 * @param editor - The tiptap editor.
 */
export function clearTiptapHistory(editor: any): void {
    const state = editor.state;
    if (!editor.view || typeof state?.constructor?.create !== "function")
        return;
    editor.view.updateState(state.constructor.create({ doc: state.doc, plugins: state.plugins }));
    // so that the toolbar sees that there is nothing to undo
    editor.view.dispatch(editor.state.tr);
}

export function getAllTiptapExtensions(tiptap: TiptapModule) {
    return Object.entries(tiptap).filter(([k, e]) => e &&
        /[A-Z]/.test(k[0]) &&
        (e.type === "extension" || e.type === "mark" || e.type === "node"))
        .map(([_, e]) => e)
}

export function defaultTiptapFileHandlerConfig() {
    return {
        allowedMimeTypes: ['image/jpeg', 'image/gif', 'image/png', 'image/webp'],
        onDrop: (currentEditor: TiptapEditor, files: Blob[], pos: any) => {
            files.forEach((file: Blob) => {
                const fileReader = new FileReader()

                fileReader.readAsDataURL(file)
                fileReader.onload = () => {
                    currentEditor
                        .chain()
                        .insertContentAt(pos, {
                            type: 'image',
                            attrs: {
                                src: fileReader.result,
                            },
                        })
                        .focus()
                        .run()
                }
            })
        },
        onPaste: (currentEditor: any, files: Blob[], htmlContent: any) => {
            files.forEach(file => {
                if (htmlContent) {
                    // if there is htmlContent, stop manual insertion & let other extensions handle insertion via inputRule
                    // you could extract the pasted file from this url string and upload it to a server for example
                    return false
                }

                const fileReader = new FileReader()

                fileReader.readAsDataURL(file)
                fileReader.onload = () => {
                    currentEditor
                        .chain()
                        .insertContentAt(currentEditor.state.selection.anchor, {
                            type: 'image',
                            attrs: {
                                src: fileReader.result,
                            }
                        })
                        .focus()
                        .run()
                }
            })
        },
    }
}