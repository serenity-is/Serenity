import { bindThis } from "@serenity-is/domwise";
import { Config, Fluent, FormValidationTexts, nsSerenity, resolveUrl, sanitizeHtml, Validator } from "../../base";
import { hideStyleAttributes } from "../../base/html-styles";
import { IReadOnly, IStringValue } from "../../interfaces";
import { LazyLoadHelper } from "../helpers/lazyloadhelper";
import { EditorProps, EditorWidget } from "./editorwidget";
import { clearTiptapHistory, defaultTiptapFileHandlerConfig, getAllTiptapExtensions, getTiptapContent, TiptapToolbar, type TiptapModule, type TiptapToolbarHiddenOption } from "./htmlcontenteditor-tiptap";
import { createTiptapStyleReader, sanitizeHtmlWithStyles } from "./htmlcontenteditor-tiptap-style";

/** The HTML editor provider to use. */
export type HtmlContentEditorProvider = "ckeditor" | "tiptap";

export type { TiptapModule, TiptapToolbarHiddenOption } from "./htmlcontenteditor-tiptap";

/**
 * Options for the {@link HtmlContentEditor}.
 */
export interface HtmlContentEditorOptions {
    /** Number of columns. */
    cols?: number;
    /** Number of rows. */
    rows?: number;
    /** The editor provider to use. */
    editorProvider?: HtmlContentEditorProvider;
}

/**
 * Configuration for the CKEditor instance.
 */
export interface CKEditorConfig {
}

// we don't have such a package right now, but this will let the user override it
// via an import map or if in future if we do, this will load that
const tiptapModuleName = "@serenity-is/tiptap";

/**
 * An editor that renders rich HTML content using CKEditor or Tiptap.
 * @typeParam P - Widget props type.
 */
export class HtmlContentEditor<P extends HtmlContentEditorOptions = HtmlContentEditorOptions> extends EditorWidget<P>
    implements IStringValue, IReadOnly {
    static override[Symbol.typeInfo] = this.registerEditor(nsSerenity, [IStringValue, IReadOnly]);

    declare private _ckInstanceReady: boolean;
    declare readonly domNode: HTMLTextAreaElement;

    /** The Tiptap module loader. */
    static tiptapModule: TiptapModule | (() => (TiptapModule | Promise<TiptapModule>)) = async () => {
        try {
            return await import(`${tiptapModuleName}`);
        } catch {
            return await import(resolveUrl("~/Serenity.Assets/tiptap/tiptap.bundle.js"));
        }
    }

    declare private tiptapEditor: any;
    declare private tiptapElement: HTMLElement;
    /** Whether the style attributes are hidden from the parser of tiptap, see createTiptapStyleReader. */
    declare private tiptapHidesStyles: boolean;

    /**
     * The value last loaded into the rich text editor, and what the editor returned for it, which is often not the same
     * HTML, e.g. CKEditor adds a line break to its end. The content is not set until the editor has loaded the value.
     */
    declare private loadedHtml: { value: string, content?: string };
    declare private tiptapSyncTimeout: ReturnType<typeof setTimeout>;
    /** How long the last {@link syncTiptap} took, in milliseconds. */
    declare private tiptapSyncTime: number;
    /** The HTML of the last document of tiptap that it was asked for. */
    declare private tiptapHtml: { doc: any, html: string };
    /** The last HTML that was sanitized for the value. */
    declare private sanitizedHtml: { html: string, result: string };

    static override createDefaultElement() { return document.createElement("textarea"); }

    /** Default editor provider. */
    static defaultEditorProvider: HtmlContentEditorProvider;

    /** Default options for the editor. */
    static readonly defaultOptions: Partial<HtmlContentEditorOptions> = {
    };

    /**
     * Creates an HTML content editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>) {
        super({
            editorProvider: HtmlContentEditor.defaultEditorProvider,
            ...HtmlContentEditor.defaultOptions,
            ...props
        });

        this.element.addClass("s-HtmlContentEditor");
        this._ckInstanceReady = false;

        const textArea = this.domNode;
        let id = textArea.getAttribute('id');
        if (!id?.trim()) {
            textArea.setAttribute('id', this.uniqueName);
            id = this.uniqueName;
        }

        if (this.options.cols != null)
            textArea.setAttribute('cols', "" + (this.options.cols ?? 0));

        if (this.options.rows != null)
            textArea.setAttribute('rows', "" + (this.options.rows ?? 0));

        this.addValidationRule(this.uniqueName, input => {
            if (input.classList.contains('required')) {
                if (!this.get_value()?.trim() || !this.sanitize(this.getCurrentHtml())?.trim())
                    return FormValidationTexts.Required;
            }

            return null;
        });

        if (HtmlContentEditor.tiptapModule && this.options.editorProvider === "tiptap") {
            Promise.resolve(typeof HtmlContentEditor.tiptapModule === "function" ?
                HtmlContentEditor.tiptapModule() : HtmlContentEditor.tiptapModule).then((tiptap: TiptapModule) => {
                    // the widget might be destroyed while the module was loading
                    if (!tiptap?.Editor || !this.domNode)
                        return;

                    this.tiptapElement = document.createElement('div');
                    this.tiptapElement.id = "tiptap_" + (this.domNode?.id ?? this.uniqueName);
                    this.tiptapElement.dataset.editorProvider = "tiptap";
                    textArea.parentElement!.insertBefore(this.tiptapElement, textArea);
                    textArea.style.visibility = 'hidden';
                    for (const k of textArea.className.split(' ')) {
                        k && this.tiptapElement.classList.add(k);
                    }
                    textArea.classList.add("s-offscreen");
                    const value = textArea.value;

                    const extensions = this.getTiptapExtensions(tiptap)
                        .filter(ext => ext != null)
                        .map(ext => this.configureTiptapExtension(ext))
                        .filter(ext => ext != null);

                    const styleReader = createTiptapStyleReader(tiptap);
                    this.tiptapHidesStyles = !!styleReader;
                    styleReader && extensions.push(styleReader);

                    this.tiptapEditor = new tiptap.Editor({
                        element: this.tiptapElement,
                        content: this.toTiptapContent(this.sanitize(value)),
                        extensions: extensions,
                        editable: !this.get_readOnly(),
                        injectNonce: Config.cspNonce,
                        editorProps: {
                            transformPastedHTML: (html: string) => this.toTiptapContent(html),
                            handleDOMEvents: {
                                // it takes every Enter otherwise, and true leaves Ctrl+Shift+Enter to the dialog, which it saves
                                keydown: (_view: any, e: KeyboardEvent) => {
                                    // the ones that can save or close a dialog
                                    if (e.key === "Escape" || e.ctrlKey || e.metaKey)
                                        this.flushTiptap();
                                    return e.key === "Enter" && e.shiftKey && (e.ctrlKey || e.metaKey);
                                }
                            }
                        }
                    });

                    this.loadedHtml = { value, content: getTiptapContent(this.tiptapEditor) };

                    const toolbar = this.createTiptapToolbar(this.tiptapEditor, this.getTiptapToolbarHidden(this.tiptapEditor));
                    this.tiptapElement.prepend(toolbar);

                    let doc = this.tiptapEditor.state?.doc;
                    this.tiptapEditor.on('update', () => {
                        // it also comes when the editor becomes read only or editable
                        const before = doc;
                        doc = this.tiptapEditor?.state?.doc;
                        if (doc && doc === before)
                            return;
                        // for a large text, it waits for a pause, as sanitizing it for each key would make typing slow
                        clearTimeout(this.tiptapSyncTimeout);
                        this.tiptapSyncTimeout = null;
                        if (this.tiptapSyncTime > 50)
                            this.tiptapSyncTimeout = setTimeout(() => this.syncTiptap(), 300);
                        else
                            this.syncTiptap();
                    });
                    this.tiptapElement.addEventListener("focusout", () => this.flushTiptap());

                    this.domNode.dataset.editorProvider = "tiptap";
                });
        }
        else if (this.options.editorProvider !== "tiptap") {
            HtmlContentEditor.includeCKEditor(() => {
                LazyLoadHelper.executeOnceWhenShown(this.domNode, () => {
                    if ((window as any)['CKEDITOR']) {
                        const config = (this as any).getConfig();
                        (window as any)['CKEDITOR'].replace(id, config);
                        this.domNode.dataset.editorProvider = "ckeditor";
                    }
                });
            });
        }
    }

    /**
     * Handles the CKEditor instance-ready event.
     * @param x - The CKEditor event.
     */
    protected handleCKInstanceReady(x: any): void {
        this._ckInstanceReady = true;

        x.editor?.container?.$ && (x.editor.container.$.dataset.editorProvider = "ckeditor");
        this.domNode.classList.forEach((clss) => { x.editor.container.$?.classList.add(clss); });
        this.domNode.classList.add('select2-offscreen');
        this.domNode.style.display = 'block';

        // for validation to work
        this.setCKEditorData(x.editor, this.domNode.value);
        x.editor.setReadOnly(this.get_readOnly());
    }

    /**
     * Loads a value into CKEditor, and keeps what the editor returns for it, see `loadedHtml`. CKEditor loads the data
     * asynchronously, and shows the first one when it is set again at once, so a value that is set while another one
     * is loading waits for it.
     */
    private setCKEditorData(editor: any, value: string): void {
        const loading = this.loadedHtml && this.loadedHtml.content == null;
        let current = this.loadedHtml = { value } as typeof this.loadedHtml;
        if (loading)
            return;

        const dataReady = () => {
            if (!this.domNode)
                return;

            if (this.loadedHtml !== current) {
                current = this.loadedHtml;
                editor.setData(current.value, dataReady);
                return;
            }

            current.content = editor.getData() ?? '';
        };
        editor.setData(value, dataReady);
    }

    /**
     * Handles the CKEditor change event.
     * @param e - The CKEditor event.
     */
    protected handleCKEditorChange(e: any): void {
        e.editor.updateElement();
        Fluent.trigger(this.domNode, "change");

        if (this.triggerKeyupEvent) {
            const validator = Validator.getInstance(this.domNode.form);
            if (validator && validator?.settings?.onkeyup) {
                // trigger validation on keyup
                validator.settings.onkeyup(this.domNode, this.triggerKeyupEvent, validator)
            }
            this.triggerKeyupEvent = null;
        }
    }

    /**
     * Handles the CKEditor key event.
     * @param e - The CKEditor event.
     */
    protected handleCKKey(e: any): void {
        this.triggerKeyupEvent = e?.data?.domEvent?.$;
    }

    /**
     * Returns the CKEditor language code.
     * @returns The language code.
     */
    protected getCKEditorLanguage(): string {
        if (!(window as any)['CKEDITOR'])
            return 'en';

        const CKEDITOR = (window as any)['CKEDITOR'];

        let lang = document.documentElement.getAttribute('lang')?.trim() || 'en';
        if (!!CKEDITOR.lang.languages[lang]) {
            return lang;
        }
        if (lang.indexOf(String.fromCharCode(45)) >= 0) {
            lang = lang.split(String.fromCharCode(45))[0];
        }
        if (!!CKEDITOR.lang.languages[lang]) {
            return lang;
        }
        return 'en';
    }

    private triggerKeyupEvent: KeyboardEvent;

    /** [DEPRECATED] Override and use getCKEditorConfig() */
    protected getConfig(): CKEditorConfig {
        return this.getCKEditorConfig();
    }

    /**
     * Returns the CKEditor configuration.
     * @returns The CKEditor config.
     */
    protected getCKEditorConfig(): CKEditorConfig {
        const boundThis = bindThis(this);

        return {
            customConfig: '',
            language: this.getCKEditorLanguage(),
            bodyClass: 's-HtmlContentBody',
            versionCheck: false,
            on: {
                instanceReady: boundThis.handleCKInstanceReady,
                change: boundThis.handleCKEditorChange,
                key: boundThis.handleCKKey
            },
            toolbarGroups: [
                {
                    name: 'clipboard',
                    groups: ['clipboard', 'undo']
                }, {
                    name: 'editing',
                    groups: ['find', 'selection', 'spellchecker']
                }, {
                    name: 'insert',
                    groups: ['links', 'insert', 'blocks', 'bidi', 'list', 'indent']
                }, {
                    name: 'forms',
                    groups: ['forms', 'mode', 'document', 'doctools', 'others', 'about', 'tools']
                }, {
                    name: 'colors'
                }, {
                    name: 'basicstyles',
                    groups: ['basicstyles', 'cleanup']
                }, {
                    name: 'align'
                }, {
                    name: 'styles'
                }],
            removeButtons: 'SpecialChar,Anchor,Subscript,Styles',
            format_tags: 'p;h1;h2;h3;pre',
            removeDialogTabs: 'image:advanced;link:advanced',
            removePlugins: 'uploadimage,image2',
            contentsCss: resolveUrl('~/Content/site/site.htmlcontent.css'),
            entities: false,
            entities_latin: false,
            entities_greek: false,
            autoUpdateElement: true,
            height: (this.options.rows == null || this.options.rows === 0) ? null :
                ((this.options.rows * 20) + 'px')
        };
    }

    /**
     * Returns the CKEditor instance for this editor.
     * @returns The CKEditor instance.
     */
    protected getCKEditorInstance() {
        const id = this.domNode.getAttribute("id");
        return (window as any)['CKEDITOR']?.instances?.[id];
    }

    private sanitize(html: string): string {
        return this.options?.editorProvider === "tiptap" ? sanitizeHtmlWithStyles(html) : sanitizeHtml(html);
    }

    /** The HTML as it is given to the parser of tiptap. */
    private toTiptapContent(html: string): string {
        return this.tiptapHidesStyles ? hideStyleAttributes(html) : html;
    }

    /**
     * Configures a Tiptap extension.
     * @param extension - The extension to configure.
     * @returns The configured extension.
     */
    protected configureTiptapExtension(extension: any): any {
        if (!extension || !extension.name)
            return extension;

        switch (extension.name) {
            case "fileHandler":
                return extension.configure(defaultTiptapFileHandlerConfig());

            case "starterKit":
                // a click on a link is to edit it, and links still open with a click while the editor is read only
                return extension.configure({ link: { openOnClick: false } });

            case "image":
                // the images that are pasted or dropped are data: addresses in the text, which it leaves out otherwise
                // when the text is loaded again
                return extension.configure({ allowBase64: true });

            case "textAlign":
                return extension.configure({
                    types: ["paragraph", "heading"],
                    alignments: ["left", "center", "right", "justify"]
                });
        }
        return extension;
    }

    /**
     * Returns the Tiptap extensions for this editor.
     * @param tiptap - The Tiptap module.
     * @returns The extensions.
     */
    protected getTiptapExtensions(tiptap: TiptapModule): any[] {
        return getAllTiptapExtensions(tiptap);
    }

    /**
     * Creates the Tiptap toolbar.
     * @param editor - The Tiptap editor.
     * @param hidden - Hidden toolbar options.
     * @returns The toolbar element.
     */
    protected createTiptapToolbar(editor: any, hidden: TiptapToolbarHiddenOption): HTMLElement {
        return <TiptapToolbar editor={editor} hidden={hidden} /> as HTMLElement;
    }

    /**
     * Returns the hidden Tiptap toolbar options.
     * @param editor - The Tiptap editor.
     * @returns The hidden options.
     */
    protected getTiptapToolbarHidden(editor: any): TiptapToolbarHiddenOption {
        return {
        };
    }

    /**
     * Cleans up the editor instance.
     */
    override destroy(): void {
        clearTimeout(this.tiptapSyncTimeout);
        if (this.editorProvider === "ckeditor") {
            const ckInstance = this.getCKEditorInstance();
            ckInstance && ckInstance.destroy(true);
        }
        else if (this.tiptapEditor) {
            this.tiptapEditor.destroy();
            delete this.tiptapEditor;
        }
        super.destroy();
    }

    /** Writes the text of tiptap into the textarea, and raises the change event. */
    private syncTiptap(): void {
        this.tiptapSyncTimeout = null;
        if (!this.domNode)
            return;
        const start = performance.now();
        this.domNode.value = this.get_value();
        this.tiptapSyncTime = performance.now() - start;
        Fluent.trigger(this.domNode, "change");
    }

    /** Does now what waits for a pause while typing. */
    private flushTiptap(): void {
        if (this.tiptapSyncTimeout != null) {
            clearTimeout(this.tiptapSyncTimeout);
            this.syncTiptap();
        }
    }

    /** Returns the HTML that is in the rich text editor now, or in the textarea until the editor is ready. */
    private getCurrentHtml(): string {
        if (this.tiptapEditor) {
            // each key asks for the value several times, which takes long for a large text
            const doc = this.tiptapEditor.state?.doc;
            if (!doc || this.tiptapHtml?.doc !== doc)
                this.tiptapHtml = { doc, html: getTiptapContent(this.tiptapEditor) };
            return this.tiptapHtml.html;
        }

        if (this.editorProvider === "ckeditor" && this._ckInstanceReady) {
            const ckInstance = this.getCKEditorInstance();
            if (ckInstance)
                return ckInstance.getData();
        }

        return this.domNode?.value;
    }

    /**
     * Returns the current HTML value. It is the value that was set, and not the one the rich text editor makes of it,
     * until the content is edited, so that a form that is only opened has no changes.
     * @returns The HTML value.
     */
    get_value(): string {
        const content = this.getCurrentHtml();
        const edited = !this.loadedHtml || (this.loadedHtml.content != null && this.loadedHtml.content !== content);
        const html = edited ? content : this.loadedHtml.value;
        if (this.sanitizedHtml?.html !== html)
            this.sanitizedHtml = { html, result: this.sanitize(html) };
        return this.sanitizedHtml.result;
    }

    /**
     * Returns the current HTML value.
     * @returns The HTML value.
     */
    get value(): string {
        return this.get_value();
    }

    /**
     * Sets the HTML value.
     * @param value - The HTML value to set.
     */
    set_value(value: string): void {
        value = this.sanitize(value ?? '');

        this.domNode.value = value;

        if (this.tiptapEditor) {
            // it triggers a change, whose handlers should also get the value that is set
            const loaded = this.loadedHtml = { value } as typeof this.loadedHtml;
            this.tiptapEditor.commands.setContent(this.toTiptapContent(value));
            loaded.content = getTiptapContent(this.tiptapEditor);
            clearTiptapHistory(this.tiptapEditor);
            return;
        }

        if (this.editorProvider === "ckeditor") {
            const ckInstance = this.getCKEditorInstance();
            if (this._ckInstanceReady && ckInstance)
                this.setCKEditorData(ckInstance, value);
        }
    }

    /** Sets the HTML value. */
    set value(v: string) {
        this.set_value(v);
    }

    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get_readOnly(): boolean {
        return !!this.domNode.getAttribute("disabled");
    }

    /**
     * Sets whether the editor is read-only.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean) {

        if (this.get_readOnly() !== value) {
            if (value) {
                this.domNode.setAttribute('disabled', 'disabled');
            }
            else {
                this.domNode.removeAttribute('disabled');
            }

            if (this.tiptapEditor) {
                this.tiptapEditor.setEditable(!value);
                return;
            }

            if (this.editorProvider === "ckeditor") {
                const ckInstance = this.getCKEditorInstance();
                if (this._ckInstanceReady && ckInstance)
                    ckInstance.setReadOnly(value);
            }
        }
    }

    /** CKEditor version to load. */
    static CKEditorVer = "4.22.1";
    /** Base path for CKEditor assets. */
    static CKEditorBasePath: string;

    /**
     * Returns the base path for CKEditor assets.
     * @returns The base path.
     */
    static getCKEditorBasePath(): string {
        let path = HtmlContentEditor.CKEditorBasePath;
        if (path == null) {
            // @ts-ignore
            if (typeof CKEDITOR_BASEPATH !== "undefined" && CKEDITOR_BASEPATH)
                // @ts-ignore
                path = CKEDITOR_BASEPATH;
            else
                return "https://cdnjs.cloudflare.com/ajax/libs/ckeditor/4.22.1/";
        }
        return path.endsWith('/') ? path : path + '/';
    }

    /**
     * Includes the CKEditor script and invokes the callback when loaded.
     * @param then - Callback invoked when CKEditor is available.
     */
    static includeCKEditor(then: () => void): void {
        if ((window as any)['CKEDITOR']) {
            return then();
        }

        const script = document.querySelector('#CKEditorScript');
        if (script) {
            return script.addEventListener("load", then);
        }
        document.head.appendChild(
            <script type="text/javascript" id="CKEditorScript" async={false} onLoad={then} nonce={Config.cspNonce}
                src={resolveUrl(HtmlContentEditor.getCKEditorBasePath() + 'ckeditor.js?v=' + HtmlContentEditor.CKEditorVer)}>
            </script>);
    };

    /**
     * Returns the active editor provider.
     * @returns The editor provider.
     */
    get editorProvider(): HtmlContentEditorProvider {
        return this.domNode?.dataset?.editorProvider as HtmlContentEditorProvider ?? null;
    }
}

/** Html content editor variant for notes with limited toolbar options, e.g. undo redo and bold / italic / underline for now */
export class HtmlNoteContentEditor<P extends HtmlContentEditorOptions = HtmlContentEditorOptions> extends HtmlContentEditor<P> {
    static override[Symbol.typeInfo] = this.registerEditor(nsSerenity);

    constructor(props: EditorProps<P>) {
        super({
            editorProvider: HtmlNoteContentEditor.defaultEditorProvider,
            ...props,
        });
    }

    protected override getCKEditorConfig(): CKEditorConfig {
        const config = super.getCKEditorConfig();
        (config as any).removeButtons += ',Cut,Copy,Paste,BulletedList,NumberedList,' +
            'Indent,Outdent,SpecialChar,Subscript,Superscript,Styles,' +
            'PasteText,PasteFromWord,Strike,Link,Unlink,CreatePlaceholder,' +
            'Image,Table,HorizontalRule,Source,Maximize,Format,Font,FontSize,' +
            'Anchor,Blockquote,CreatePlaceholder,BGColor,JustifyLeft,JustifyCenter,' +
            'JustifyRight,JustifyBlock,Superscript,RemoveFormat';

        (config as any).removePlugins = 'elementspath,uploadimage,image2';
        return config;
    }

    protected override configureTiptapExtension(extension: any): any {
        extension = super.configureTiptapExtension(extension);

        switch (extension?.name) {
            case "starterKit":
                extension = extension.configure({
                    blockquote: false,
                    bulletList: false,
                    code: false,
                    codeBlock: false,
                    heading: false,
                    horizontalRule: false,
                    listItem: false,
                    listKeymap: false,
                    link: false,
                    orderedList: false,
                    strike: false
                });
                break;
        }

        return extension;
    }

    protected override getTiptapExtensions(tiptap: TiptapModule): any[] {
        return [tiptap.StarterKit];
    }
}

/** 
 * This is originally was intended to be a subset more compatible with reports,
 * which was necessary as most report rendering engines had limited HTML/CSS support. 
 * We will revisit this if needed in future.
 */
export class HtmlReportContentEditor<P extends HtmlContentEditorOptions = HtmlContentEditorOptions> extends HtmlContentEditor<P> {
    static override[Symbol.typeInfo] = this.registerEditor(nsSerenity);

    constructor(props: EditorProps<P>) {
        super({
            editorProvider: HtmlReportContentEditor.defaultEditorProvider,
            ...props,
        });
    }

    protected override getCKEditorConfig(): CKEditorConfig {
        const config = super.getCKEditorConfig();
        (config as any).removeButtons += ',Cut,Copy,Paste,BulletedList,NumberedList,' +
            'Indent,Outdent,SpecialChar,Subscript,Superscript,Styles,' +
            'PasteText,PasteFromWord,Strike,Link,Unlink,CreatePlaceholder,' +
            'Image,Table,HorizontalRule,Source,Maximize,Format,Font,FontSize,' +
            'Anchor,Blockquote,CreatePlaceholder,BGColor,' +
            'JustifyBlock,Superscript,RemoveFormat';

        (config as any).removePlugins = 'elementspath,uploadimage,image2';
        return config;
    }

    protected override getTiptapToolbarHidden(editor: any): TiptapToolbarHiddenOption {
        return {
            alignmentJustify: true
        };
    }

    protected override configureTiptapExtension(extension: any): any {
        extension = super.configureTiptapExtension(extension);

        switch (extension?.name) {
            case "starterKit":
                extension = extension.configure({
                    blockquote: false,
                    bulletList: false,
                    code: false,
                    codeBlock: false,
                    heading: false,
                    horizontalRule: false,
                    listItem: false,
                    listKeymap: false,
                    link: false,
                    orderedList: false,
                    strike: false
                });

            case "textAlign":
                extension = extension.configure({
                    alignments: ["left", "center", "right"]
                });
                break;
        }

        return extension;
    }
}

