import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Validator } from "../../base";
import { HtmlContentEditor, HtmlNoteContentEditor, HtmlReportContentEditor } from "./htmlcontenteditor";

class TestHtmlContentEditor extends HtmlContentEditor<any> {
    protected override getTiptapExtensions() {
        return [];
    }

    protected override createTiptapToolbar() {
        return document.createElement("div");
    }

    getConfigForTest() {
        return this.getCKEditorConfig();
    }

    getConfigLegacy() {
        return this.getConfig();
    }

    getLanguageForTest() {
        return this.getCKEditorLanguage();
    }

    configureForTest(extension: any) {
        return this.configureTiptapExtension(extension);
    }
}

describe("HtmlContextEditor", () => {
    it('getCKEditorBasePath returns CDNJS url by default', function () {
        expect(HtmlContentEditor.getCKEditorBasePath()).toBe("https://cdnjs.cloudflare.com/ajax/libs/ckeditor/4.22.1/");
    });

    it('getCKEditorBasePath returns CKEDITOR_BASEPATH if set', function () {
        (window as any)["CKEDITOR_BASEPATH"] = "/ceb/";
        try {
            expect(HtmlContentEditor.getCKEditorBasePath()).toBe('/ceb/');
        }
        finally {
            delete (window as any)["CKEDITOR_BASEPATH"];
        }
    });

    it('getCKEditorBasePath returns HtmlContentEditor.CKEditorBasePath if set', function () {
        HtmlContentEditor.CKEditorBasePath = '~/myck/';
        try {
            expect(HtmlContentEditor.getCKEditorBasePath()).toBe('~/myck/');
        }
        finally {
            delete HtmlContentEditor.CKEditorBasePath;
        }
    });

    it('getCKEditorBasePath gives priority to HtmlContentEditor.CKEditorBasePath', function () {
        HtmlContentEditor.CKEditorBasePath = '~/myck2/';
        (window as any)["CKEDITOR_BASEPATH"] = "/ceb/";
        try {
            expect(HtmlContentEditor.getCKEditorBasePath()).toBe('~/myck2/');
        }
        finally {
            delete HtmlContentEditor.CKEditorBasePath;
            delete (window as any)["CKEDITOR_BASEPATH"];
        }
    });

    it('getCKEditorBasePath adds trailing slash to result for global var', function () {
        (window as any)["CKEDITOR_BASEPATH"] = "/ceb";
        try {
            expect(HtmlContentEditor.getCKEditorBasePath()).toBe('/ceb/');
        }
        finally {
            delete (window as any)["CKEDITOR_BASEPATH"];
        }
    });

    it('getCKEditorBasePath adds trailing slash to result for static member', function () {
        HtmlContentEditor.CKEditorBasePath = '~/myck';
        try {
            expect(HtmlContentEditor.getCKEditorBasePath()).toBe('~/myck/');
        }
        finally {
            delete HtmlContentEditor.CKEditorBasePath;
        }
    });

    it("initializes, synchronizes, and destroys a Tiptap editor", async () => {
        const updates: Record<string, () => void> = {};
        let html = "<p>initial</p>";
        const tiptapEditor: any = {
            commands: { setContent: vi.fn() },
            isEditable: true,
            getJSON: () => ({ content: [{ content: [{ text: "content" }] }] }),
            getHTML: () => html,
            on: vi.fn((event: string, callback: () => void) => updates[event] = callback),
            setEditable: vi.fn(),
            destroy: vi.fn()
        };
        const FakeEditor = function (this: any, options: any) {
            Object.assign(tiptapEditor, { options });
            return tiptapEditor;
        };
        const previousModule = HtmlContentEditor.tiptapModule;
        HtmlContentEditor.tiptapModule = { Editor: FakeEditor } as any;
        const textarea = document.createElement("textarea");
        textarea.value = "<p>initial</p>";
        document.body.appendChild(textarea);

        try {
            const editor: any = new TestHtmlContentEditor({ element: textarea, editorProvider: "tiptap" });
            await Promise.resolve();
            expect(textarea.dataset.editorProvider).toBe("tiptap");
            expect(editor.tiptapEditor.options.content).toBe("<p>initial</p>");
            expect(editor.get_value()).toBe("<p>initial</p>");

            // Ctrl+Shift+Enter is for the dialog, and not for the editor
            const keydown = editor.tiptapEditor.options.editorProps.handleDOMEvents.keydown;
            const enter = (opt: KeyboardEventInit) => keydown(null, new KeyboardEvent("keydown", { key: "Enter", ...opt }));
            expect(enter({ ctrlKey: true, shiftKey: true })).toBe(true);
            expect(enter({ metaKey: true, shiftKey: true })).toBe(true);
            expect(enter({ ctrlKey: true })).toBe(false);
            expect(enter({ shiftKey: true })).toBe(false);

            editor.set_value("<p>updated</p>");
            expect(textarea.value).toBe("<p>updated</p>");
            expect(tiptapEditor.commands.setContent).toHaveBeenCalledWith("<p>updated</p>");
            editor.set_readOnly(true);
            expect(textarea.disabled).toBe(true);
            expect(tiptapEditor.setEditable).toHaveBeenCalledWith(false);
            editor.set_readOnly(false);
            expect(textarea.disabled).toBe(false);
            html = "<p>content</p>";
            updates.update();
            expect(textarea.value).toBe("<p>content</p>");
            expect(editor.get_value()).toBe("<p>content</p>");
            editor.destroy();
            expect(tiptapEditor.destroy).toHaveBeenCalled();
        }
        finally {
            HtmlContentEditor.tiptapModule = previousModule;
            textarea.remove();
        }
    });

    it("builds CKEditor configuration and resolves language fallbacks", () => {
        const textarea = document.createElement("textarea");
        const editor: any = Object.create(TestHtmlContentEditor.prototype);
        editor.domNode = textarea;
        editor.options = { rows: 4 };
        const config: any = editor.getConfigForTest();
        expect(config.language).toBe("en");
        expect(config.height).toBe("80px");
        expect(config.on.instanceReady).toBeTypeOf("function");
        expect(config.contentsCss).toContain("site.htmlcontent.css");

        const previousCKEditor = (window as any).CKEDITOR;
        (window as any).CKEDITOR = { lang: { languages: { "tr": {}, "en": {} } } };
        try {
            document.documentElement.setAttribute("lang", "tr-TR");
            expect(editor.getLanguageForTest()).toBe("tr");
            document.documentElement.setAttribute("lang", "de");
            expect(editor.getLanguageForTest()).toBe("en");
        }
        finally {
            (window as any).CKEDITOR = previousCKEditor;
            document.documentElement.removeAttribute("lang");
        }
    });

    it("loads CKEditor through existing and newly created scripts", () => {
        const previousCKEditor = (window as any).CKEDITOR;
        const callback = vi.fn();
        (window as any).CKEDITOR = {};
        HtmlContentEditor.includeCKEditor(callback);
        expect(callback).toHaveBeenCalledTimes(1);
        delete (window as any).CKEDITOR;

        const existing = document.createElement("script");
        existing.id = "CKEditorScript";
        document.head.appendChild(existing);
        HtmlContentEditor.includeCKEditor(callback);
        existing.dispatchEvent(new Event("load"));
        expect(callback).toHaveBeenCalledTimes(2);
        existing.remove();

        HtmlContentEditor.includeCKEditor(callback);
        const created = document.querySelector<HTMLScriptElement>("#CKEditorScript")!;
        expect(created.src).toContain("ckeditor.js?v=4.22.1");
        created.remove();
        (window as any).CKEDITOR = previousCKEditor;
    });

    it("applies note and report editor configuration overrides", () => {
        const note: any = Object.create(HtmlNoteContentEditor.prototype);
        note.options = { rows: 0 };
        note.domNode = document.createElement("textarea");
        const noteConfig: any = note.getCKEditorConfig();
        expect(noteConfig.removeButtons).toContain("Cut,Copy,Paste");
        expect(noteConfig.removePlugins).toBe("elementspath,uploadimage,image2");

        const report: any = Object.create(HtmlReportContentEditor.prototype);
        report.options = { rows: 0 };
        report.domNode = document.createElement("textarea");
        const reportConfig: any = report.getCKEditorConfig();
        expect(reportConfig.removeButtons).toContain("JustifyBlock");
        expect(reportConfig.removePlugins).toBe("elementspath,uploadimage,image2");
        expect(report.getTiptapToolbarHidden(null).alignmentJustify).toBe(true);
        expect(report.configureTiptapExtension({ name: "textAlign", configure: vi.fn(() => "configured") })).toBe("configured");
    });

    it("creates the default textarea element and delegates config", () => {
        expect(HtmlContentEditor.createDefaultElement().tagName).toBe("TEXTAREA");
        const editor: any = Object.create(TestHtmlContentEditor.prototype);
        editor.domNode = document.createElement("textarea");
        editor.options = {};
        expect(editor.getConfigLegacy()).toEqual(editor.getCKEditorConfig());
    });

    it("configures the CKEditor constructor path and validates required", () => {
        const replaceSpy = vi.fn();
        (window as any).CKEDITOR = { replace: replaceSpy, instances: {}, lang: { languages: { en: {} } } };
        const textarea = document.createElement("textarea");
        textarea.name = "HtmlContent";
        Object.defineProperty(textarea, "offsetWidth", { value: 100, configurable: true });
        Object.defineProperty(textarea, "offsetHeight", { value: 100, configurable: true });
        const editor = new HtmlContentEditor({ element: textarea, cols: 40, rows: 5 } as any);
        expect(textarea.getAttribute("cols")).toBe("40");
        expect(textarea.getAttribute("rows")).toBe("5");
        expect(replaceSpy).toHaveBeenCalled();
        expect(textarea.dataset.editorProvider).toBe("ckeditor");

        const form = document.createElement("form");
        form.appendChild(textarea);
        document.body.appendChild(form);
        const validator = new Validator(form, {});
        textarea.classList.add("required");
        textarea.value = "";
        expect(validator.element(textarea)).toBe(false);
        textarea.value = "<p>x</p>";
        expect(validator.element(textarea)).toBe(true);
        editor.destroy();
        delete (window as any).CKEDITOR;
        form.remove();
    });

    it("handles CKEditor instance ready, change, and key events", () => {
        const editor: any = Object.create(HtmlContentEditor.prototype);
        editor.domNode = document.createElement("textarea");
        editor.domNode.classList.add("s-HtmlContentBody");
        editor.get_readOnly = () => false;
        editor.triggerKeyupEvent = null;
        const container = document.createElement("div");
        const fakeEditor = { container: { $: container }, setData: vi.fn(), setReadOnly: vi.fn(), updateElement: vi.fn() };
        editor.handleCKInstanceReady({ editor: fakeEditor });
        expect(editor._ckInstanceReady).toBe(true);
        expect(fakeEditor.setData).toHaveBeenCalledWith("", expect.any(Function));
        expect(fakeEditor.setReadOnly).toHaveBeenCalledWith(false);

        const keyEvent = { data: { domEvent: { $: {} } } };
        editor.handleCKKey(keyEvent);
        expect(editor.triggerKeyupEvent).toBe(keyEvent.data.domEvent.$);

        const form = document.createElement("form");
        form.appendChild(editor.domNode);
        document.body.appendChild(form);
        const onkeyup = vi.fn();
        new Validator(form, { onkeyup } as any);
        editor.handleCKEditorChange({ editor: fakeEditor });
        expect(fakeEditor.updateElement).toHaveBeenCalled();
        expect(onkeyup).toHaveBeenCalled();
        expect(editor.triggerKeyupEvent).toBeNull();
        form.remove();
    });

    it("reads, writes, and destroys through a fake CKEditor instance", () => {
        const textarea = document.createElement("textarea");
        textarea.id = "ed1";
        textarea.value = "<p>html</p>";
        const ckInstance = { getData: vi.fn(() => "<p>data</p>"), setData: vi.fn(), setReadOnly: vi.fn(), destroy: vi.fn() };
        (window as any).CKEDITOR = { instances: { ed1: ckInstance }, lang: { languages: { en: {} } } };
        const editor: any = Object.create(HtmlContentEditor.prototype);
        editor.domNode = textarea;
        editor.options = {};
        editor._ckInstanceReady = true;
        editor.domNode.dataset.editorProvider = "ckeditor";
        expect(editor.get_value()).toBe("<p>data</p>");
        editor.set_value("<p>new</p>");
        expect(ckInstance.setData).toHaveBeenCalledWith("<p>new</p>", expect.any(Function));
        editor.destroy();
        expect(ckInstance.destroy).toHaveBeenCalledWith(true);
        delete (window as any).CKEDITOR;
    });

    it("applies readonly through a fake CKEditor instance", () => {
        const textarea = document.createElement("textarea");
        textarea.id = "ed2";
        const ckInstance = { setReadOnly: vi.fn() };
        (window as any).CKEDITOR = { instances: { ed2: ckInstance }, lang: { languages: { en: {} } } };
        const editor: any = Object.create(HtmlContentEditor.prototype);
        editor.domNode = textarea;
        editor.options = {};
        editor._ckInstanceReady = true;
        editor.domNode.dataset.editorProvider = "ckeditor";
        expect(editor.get_readOnly()).toBe(false);
        editor.set_readOnly(true);
        expect(ckInstance.setReadOnly).toHaveBeenCalledWith(true);
        expect(textarea.hasAttribute("disabled")).toBe(true);
        editor.set_readOnly(false);
        expect(ckInstance.setReadOnly).toHaveBeenCalledWith(false);
        delete (window as any).CKEDITOR;
    });

    it("falls back to the textarea value without a provider", () => {
        const textarea = document.createElement("textarea");
        textarea.value = "<p>fallback</p>";
        const editor: any = Object.create(HtmlContentEditor.prototype);
        editor.domNode = textarea;
        expect(editor.get_value()).toBe("<p>fallback</p>");
        expect(editor.value).toBe("<p>fallback</p>");
        editor.value = "<p>via-prop</p>";
        expect(textarea.value).toBe("<p>via-prop</p>");
    });

    it("exposes base extension helpers and validates required content", () => {
        const editor: any = Object.create(HtmlContentEditor.prototype);
        const extension = { type: "extension" };
        const mark = { type: "mark" };
        expect(editor.getTiptapExtensions({ StarterKit: extension, Bold: mark })).toEqual([extension, mark]);
        const plain = { name: "plain" };
        expect(editor.configureTiptapExtension(plain)).toBe(plain);

        const form = document.createElement("form");
        const textarea = document.createElement("textarea");
        textarea.name = "Content";
        form.appendChild(textarea);
        document.body.appendChild(form);
        const htmlEditor = new TestHtmlContentEditor({ element: textarea } as any);
        const validator = new Validator(form, {});
        textarea.classList.add("required");
        textarea.value = "";
        expect(validator.element(textarea)).toBe(false);
        textarea.value = "<p>ok</p>";
        expect(validator.element(textarea)).toBe(true);
        htmlEditor.destroy();
        form.remove();
    });

    it("constructs note and report editor instances", () => {
        const noteTextarea = document.createElement("textarea");
        document.body.appendChild(noteTextarea);
        const note = new HtmlNoteContentEditor({ element: noteTextarea } as any);
        expect(note.domNode).toBe(noteTextarea);
        note.destroy();

        const reportTextarea = document.createElement("textarea");
        document.body.appendChild(reportTextarea);
        const report = new HtmlReportContentEditor({ element: reportTextarea } as any);
        expect(report.domNode).toBe(reportTextarea);
        report.destroy();
        noteTextarea.remove();
        reportTextarea.remove();
    });

    it("exposes the ckeditor instance and resolves exact language keys", () => {
        const textarea = document.createElement("textarea");
        textarea.id = "x";
        const ckInstance = {};
        (window as any).CKEDITOR = { instances: { x: ckInstance }, lang: { languages: { en: {}, tr: {} } } };
        const editor: any = Object.create(TestHtmlContentEditor.prototype);
        editor.domNode = textarea;
        editor.options = {};
        expect(editor.getCKEditorInstance()).toBe(ckInstance);
        document.documentElement.setAttribute("lang", "tr");
        expect(editor.getLanguageForTest()).toBe("tr");
        document.documentElement.removeAttribute("lang");
        delete (window as any).CKEDITOR;
    });

    it("configures note and report tiptap extensions", () => {
        const note: any = Object.create(HtmlNoteContentEditor.prototype);
        const kit = { name: "starterKit", configure: vi.fn(() => "configured") };
        expect(note.configureTiptapExtension(kit)).toBe("configured");
        expect(note.getTiptapExtensions({ StarterKit: "SK" })).toEqual(["SK"]);
        const report: any = Object.create(HtmlReportContentEditor.prototype);
        expect(report.configureTiptapExtension({ name: "starterKit", configure: vi.fn(() => ({ configure: vi.fn(() => ({})) })) })).toBeDefined();
        expect(report.configureTiptapExtension({ name: "textAlign", configure: vi.fn(() => ({ configure: vi.fn(() => ({})) })) })).toBeDefined();
    });

    it("builds a tiptap toolbar through the base editor", () => {
        const editor: any = Object.create(HtmlContentEditor.prototype);
        const fakeTiptap: any = {
            isEditable: true,
            isActive: () => false,
            can: () => new Proxy({}, { get: () => () => true }),
            chain: () => ({ focus: () => ({ run: () => true }) }),
            extensionManager: { extensions: [{ name: "textAlign" }] },
            on: vi.fn(),
            schema: { spec: { marks: new Map(), nodes: new Map() } },
            state: { selection: { node: null, empty: true } }
        };
        const el = editor.createTiptapToolbar(fakeTiptap, {}) as HTMLElement;
        expect(el.getAttribute("role")).toBe("toolbar");
    });

    it("ignores tiptap modules without an editor", async () => {
        const previousModule = HtmlContentEditor.tiptapModule;
        HtmlContentEditor.tiptapModule = {} as any;
        const textarea = document.createElement("textarea");
        document.body.appendChild(textarea);
        const editor = new TestHtmlContentEditor({ element: textarea, editorProvider: "tiptap" } as any);
        await Promise.resolve();
        expect(editor["tiptapEditor"]).toBeUndefined();
        editor.destroy();
        HtmlContentEditor.tiptapModule = previousModule;
        textarea.remove();
    });

    it("maps tiptap extensions through the configured pipeline", async () => {
        class ExtensionEditor extends TestHtmlContentEditor {
            protected override getTiptapExtensions() {
                return [
                    { name: "fileHandler", configure: vi.fn(() => "fh") },
                    { name: "textAlign", configure: vi.fn(() => "ta") },
                    null,
                    { name: "plain" }
                ] as any;
            }
        }
        const previousModule = HtmlContentEditor.tiptapModule;
        HtmlContentEditor.tiptapModule = {
            Editor: function (this: any, options: any) {
                Object.assign(this, options);
                this.on = vi.fn();
                this.destroy = vi.fn();
                this.getJSON = () => ({ content: [] });
                this.getHTML = () => "";
            }
        } as any;
        const textarea = document.createElement("textarea");
        document.body.appendChild(textarea);
        const editor: any = new ExtensionEditor({ element: textarea, editorProvider: "tiptap" } as any);
        await Promise.resolve();
        expect(editor.tiptapEditor).toBeTruthy();
        editor.destroy();
        HtmlContentEditor.tiptapModule = previousModule;
        textarea.remove();
    });
});

describe("HtmlContentEditor value of content that is not edited", () => {
    /** Loads data asynchronously like CKEditor does, and returns it with a line break at its end */
    class FakeCKEditor {
        content = "";
        container = { $: document.createElement("div") };
        private callbacks: (() => void)[] = [];

        setData = vi.fn((value: string, callback?: () => void) => {
            callback && this.callbacks.push(callback);
            this.content = value;
        });

        getData() {
            return this.content && (this.content.trimEnd() + "\n");
        }

        setReadOnly() { }
        destroy() { }

        dataReady() {
            this.callbacks.splice(0).forEach(callback => callback());
        }
    }

    function createCKEditor(value: string) {
        const textarea = document.createElement("textarea");
        textarea.id = "unedited";
        const ck = new FakeCKEditor();
        (window as any).CKEDITOR = { replace: vi.fn(), instances: { unedited: ck }, lang: { languages: { en: {} } } };
        document.body.appendChild(textarea);
        Object.defineProperty(textarea, "offsetWidth", { value: 100, configurable: true });
        Object.defineProperty(textarea, "offsetHeight", { value: 100, configurable: true });
        const editor: any = new HtmlContentEditor({ element: textarea } as any);
        editor.value = value;
        return { ck, editor, textarea };
    }

    afterEach(() => {
        delete (window as any).CKEDITOR;
        document.body.innerHTML = "";
    });

    it("keeps the value that was set when CKEditor returns it with other HTML", () => {
        const { ck, editor } = createCKEditor("<ul><li>a</li></ul>");
        expect(editor.value).toBe("<ul><li>a</li></ul>");

        editor.handleCKInstanceReady({ editor: ck });
        expect(editor.value).toBe("<ul><li>a</li></ul>");
        ck.dataReady();
        expect(ck.getData()).toBe("<ul><li>a</li></ul>\n");
        expect(editor.value).toBe("<ul><li>a</li></ul>");

        // the value of another record
        editor.value = "<p>b</p>";
        expect(editor.value).toBe("<p>b</p>");
        ck.dataReady();
        expect(editor.value).toBe("<p>b</p>");
        editor.destroy();
    });

    it("returns the content of CKEditor once it is edited, and the value again when the edit is undone", () => {
        const { ck, editor } = createCKEditor("<p>a</p>");
        editor.handleCKInstanceReady({ editor: ck });
        ck.dataReady();
        ck.content = "<p>ab</p>";
        expect(editor.value).toBe("<p>ab</p>\n");
        ck.content = "";
        expect(editor.value).toBe("");
        ck.content = "<p>a</p>";
        expect(editor.value).toBe("<p>a</p>");
        editor.destroy();
    });

    it("loads the last one of the values that are set while CKEditor is loading", () => {
        const { ck, editor } = createCKEditor("<p>a</p>");
        editor.handleCKInstanceReady({ editor: ck });
        editor.value = "<p>b</p>";
        editor.value = "<p>c</p>";
        expect(editor.value).toBe("<p>c</p>");
        // CKEditor shows the first one when it is set twice at once
        expect(ck.setData).toHaveBeenCalledTimes(1);

        ck.dataReady();
        expect(ck.setData).toHaveBeenCalledTimes(2);
        expect(ck.content).toBe("<p>c</p>");
        ck.dataReady();
        expect(ck.setData).toHaveBeenCalledTimes(2);
        expect(editor.value).toBe("<p>c</p>");
        ck.content = "<p>d</p>";
        expect(editor.value).toBe("<p>d</p>\n");
        editor.destroy();
    });

    it("ignores the data that is ready after the editor is destroyed", () => {
        const { ck, editor } = createCKEditor("<p>a</p>");
        editor.handleCKInstanceReady({ editor: ck });
        editor.value = "<p>b</p>";
        editor.destroy();
        ck.dataReady();
        expect(ck.setData).toHaveBeenCalledTimes(1);
    });

    it("still requires content when the value looks empty in the editor", () => {
        const { ck, editor, textarea } = createCKEditor("<p></p>");
        const form = document.body.appendChild(document.createElement("form"));
        form.appendChild(textarea);
        editor.handleCKInstanceReady({ editor: ck });
        ck.dataReady();
        const validator = new Validator(form, {});
        textarea.classList.add("required");
        expect(validator.element(textarea)).toBe(true);
        vi.spyOn(ck, "getData").mockReturnValue("");
        editor.value = "<p> </p>";
        ck.dataReady();
        expect(editor.value).toBe("<p> </p>");
        expect(validator.element(textarea)).toBe(false);
        editor.destroy();
    });

    it("keeps the value that was set when Tiptap returns it with other HTML", async () => {
        let html = "";
        const load = (value: string) => { html = value.replace(/b>/g, "strong>"); };
        const previousModule = HtmlContentEditor.tiptapModule;
        HtmlContentEditor.tiptapModule = {
            Editor: function (this: any, options: any) {
                load(options.content);
                this.commands = { setContent: load };
                this.getJSON = () => ({ content: [{ content: [{ text: html }] }] });
                this.getHTML = () => html;
                this.on = vi.fn();
                this.destroy = vi.fn();
            }
        } as any;
        try {
            const textarea = document.body.appendChild(document.createElement("textarea"));
            const editor: any = new TestHtmlContentEditor({ element: textarea, editorProvider: "tiptap" });
            editor.value = "<p><b>a</b></p>";
            await Promise.resolve();
            expect(editor.tiptapEditor).toBeTruthy();
            expect(html).toBe("<p><strong>a</strong></p>");
            expect(editor.value).toBe("<p><b>a</b></p>");
            editor.value = "<p><b>c</b></p>";
            expect(editor.value).toBe("<p><b>c</b></p>");
            // tiptap adds an empty paragraph after a list when the editor is clicked
            editor.value = "<ul><li><b>c</b></li></ul>";
            html += "<p></p>";
            expect(editor.value).toBe("<ul><li><b>c</b></li></ul>");
            html = "<ul><li><strong>cd</strong></li></ul><p></p>";
            expect(editor.value).toBe("<ul><li><strong>cd</strong></li></ul>");
            html = "<p>a</p><p></p>";
            expect(editor.value).toBe("<p>a</p><p></p>");
            html = "<p><strong>cd</strong></p>";
            expect(editor.value).toBe("<p><strong>cd</strong></p>");
            editor.destroy();
        }
        finally {
            HtmlContentEditor.tiptapModule = previousModule;
        }
    });

    it("hides the style attributes from the Tiptap parser, and returns them in the value", async () => {
        const hidden = (html: string) => html.replace(/ style=/g, " data-s-hidden-style=");
        let options: any;
        const setContent = vi.fn();
        const previousModule = HtmlContentEditor.tiptapModule;
        HtmlContentEditor.tiptapModule = {
            Mark: { create: (x: any) => x },
            Editor: function (this: any, opt: any) {
                options = opt;
                this.commands = { setContent };
                this.getJSON = () => ({ content: [{ content: [{ text: "a" }] }] });
                this.getHTML = () => "<p>a</p>";
                this.on = vi.fn();
                this.destroy = vi.fn();
            }
        } as any;
        try {
            const textarea = document.body.appendChild(document.createElement("textarea"));
            const editor: any = new TestHtmlContentEditor({ element: textarea, editorProvider: "tiptap" });
            const html = `<p style="text-align: center">a</p>`;
            editor.value = html;
            await Promise.resolve();
            expect(options.content).toBe(hidden(html));
            expect(options.extensions.at(-1).name).toBe("hiddenStyleReader");
            expect(options.editorProps.transformPastedHTML(html)).toBe(hidden(html));
            expect(editor.value).toBe(html);
            expect(textarea.value).toBe(html);
            editor.value = html.replace("center", "right");
            expect(setContent).toHaveBeenCalledWith(hidden(html).replace("center", "right"));
            expect(editor.value).toBe(html.replace("center", "right"));
            editor.destroy();
        }
        finally {
            HtmlContentEditor.tiptapModule = previousModule;
        }
    });

    describe("with a Tiptap that works like the real one", () => {
        let previousModule: any;
        let load: () => void;
        let tiptap: any;
        let textarea: HTMLTextAreaElement;

        beforeEach(() => {
            previousModule = HtmlContentEditor.tiptapModule;
            tiptap = null;
            const module = {
                Editor: function (this: any, options: any) {
                    tiptap = this;
                    const handlers: (() => void)[] = [];
                    const emit = () => handlers.forEach(x => x());
                    this.options = options;
                    this.html = options.content;
                    this.edit = (html: string) => { this.html = html; emit(); };
                    this.commands = { setContent: (html: string) => this.edit(html.replace(/b>/g, "strong>")) };
                    Object.defineProperty(this, "isEditable", { get: () => options.editable !== false });
                    this.setEditable = (value: boolean) => { options.editable = value; emit(); };
                    this.getHTML = () => this.html || "<p></p>";
                    this.getJSON = () => ({ type: "doc", content: [/<img/.test(this.html) ? { type: "image" } : /\w<\//.test(this.html) ? { type: "paragraph", content: [{}] } : { type: "paragraph" }] });
                    this.on = (name: string, handler: () => void) => name === "update" && handlers.push(handler);
                    this.destroy = vi.fn();
                }
            };
            HtmlContentEditor.tiptapModule = (() => new Promise(resolve => load = () => resolve(module))) as any;
            textarea = document.body.appendChild(document.createElement("textarea"));
        });

        afterEach(() => {
            HtmlContentEditor.tiptapModule = previousModule;
            textarea.remove();
        });

        const create = () => new TestHtmlContentEditor({ element: textarea, editorProvider: "tiptap" }) as HtmlContentEditor;

        it("is read only when that is set before Tiptap is loaded", async () => {
            const editor = create();
            editor.set_readOnly(true);
            load();
            await vi.waitFor(() => expect(tiptap).not.toBeNull());
            expect(tiptap.isEditable).toBe(false);
            editor.set_readOnly(false);
            expect(tiptap.isEditable).toBe(true);
            editor.destroy();
        });

        it("does nothing when it is destroyed before Tiptap is loaded", async () => {
            const editor = create();
            editor.destroy();
            textarea.remove();
            const inserted = vi.spyOn(document, "createElement");
            try {
                load();
                await new Promise(resolve => setTimeout(resolve));
                expect(tiptap).toBeNull();
                expect(inserted).not.toHaveBeenCalled();
            }
            finally {
                inserted.mockRestore();
            }
        });

        it("returns the value that is set to the handlers of the change it triggers", async () => {
            const editor = create();
            load();
            await vi.waitFor(() => expect(textarea.dataset.editorProvider).toBe("tiptap"));
            const values: string[] = [];
            textarea.addEventListener("change", () => values.push(editor.value, textarea.value));
            editor.value = "<p><b>New</b></p>";
            expect(values).toEqual(["<p><b>New</b></p>", "<p><b>New</b></p>"]);
            expect(editor.value).toBe("<p><b>New</b></p>");
            tiptap.edit("<p><strong>Newer</strong></p>");
            expect(values.slice(2)).toEqual(["<p><strong>Newer</strong></p>", "<p><strong>Newer</strong></p>"]);
            editor.destroy();
        });

        it("keeps the last value when a change handler sets another one", async () => {
            const editor = create();
            load();
            await vi.waitFor(() => expect(textarea.dataset.editorProvider).toBe("tiptap"));
            textarea.addEventListener("change", () => editor.value = "<p><b>second</b></p>", { once: true });
            editor.value = "<p><b>first</b></p>";
            expect(editor.value).toBe("<p><b>second</b></p>");
            tiptap.edit("<p>edited</p>");
            expect(editor.value).toBe("<p>edited</p>");
            editor.destroy();
        });

        it("returns an empty value when the only image is deleted", async () => {
            const editor = create();
            load();
            await vi.waitFor(() => expect(textarea.dataset.editorProvider).toBe("tiptap"));
            editor.value = `<img src="/a.png">`;
            expect(editor.value).toBe(`<img src="/a.png">`);
            tiptap.edit("<p></p>");
            expect(editor.value).toBe("");
            tiptap.edit(`<img src="/b.png">`);
            expect(editor.value).toBe(`<img src="/b.png">`);
            editor.destroy();
        });
    });

    it("does not open the links of the full Tiptap editor with a click", () => {
        const editor: any = Object.create(HtmlContentEditor.prototype);
        const configure = vi.fn();
        editor.configureTiptapExtension({ name: "starterKit", configure });
        expect(configure).toHaveBeenCalledWith({ link: { openOnClick: false } });
    });
});
