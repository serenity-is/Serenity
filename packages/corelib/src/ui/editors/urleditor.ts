import { Fluent, nsSerenity, Validator } from "../../base";
import { ValidationHelper } from "../../compat";
import { IStringValue } from "../../interfaces";
import { EditorProps } from "./editorwidget";
import { StringEditor } from "./stringeditor";

/**
 * An editor that renders a URL input and auto-prefixes missing schemes on blur.
 * @typeParam P - Widget props type.
 */
export class URLEditor<P = {}> extends StringEditor<P> {
    static override[Symbol.typeInfo] = this.registerEditor(nsSerenity, [IStringValue]);

    /**
     * Creates a URL editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>) {
        super(props);

        this.domNode.classList.add("url");
        this.domNode.setAttribute("title", "URL should be entered in format: 'http://www.site.com/page'.");

        // before the handlers of the change event, so that they see the address as it is saved
        const addProtocol = (e: Event) => {
            const validator = ValidationHelper.getValidator(this.domNode);
            if (validator == null || (e.type !== "change" && !this.domNode.classList.contains("error")))
                return;

            const value = this.domNode.value?.trim();
            if (!value || Validator.methods.url(value, this.domNode))
                return;

            if (Validator.methods.url("http://" + value, this.domNode)) {
                this.domNode.value = "http://" + value;
                this.domNode.classList.contains("error") && validator.element(this.domNode);
            }
        };
        Fluent.on(this.domNode, "change." + this.uniqueName, addProtocol);
        Fluent.on(this.domNode, "blur." + this.uniqueName, addProtocol);
    }
}