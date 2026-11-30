import { getElementReadOnly, nsSerenity, setElementReadOnly } from "../../base";
import { Widget, WidgetProps } from "../widgets/widget";

/**
 * Props for editor widgets, extending widget props with editor-specific options.
 * @typeParam T - Widget props type.
 */
export type EditorProps<T> = WidgetProps<T> & {
    /** Initial value for the editor. */
    initialValue?: any;
    /**
     * Asks an editor whose class can initialize late (see Widget.lateInit) to do so, e.g. to load its lookup
     * asynchronously, which the property grid of a form that initializes late does, and which waits for it. An editor
     * made without it initializes in its constructor, as before.
     */
    lateInit?: boolean;
    /** Maximum input length. */
    maxLength?: number;
    /** Field name. */
    name?: string;
    /** Placeholder text. */
    placeholder?: string;
    /** Whether the field is required. */
    required?: boolean;
    /** Whether the editor is read-only. */
    readOnly?: boolean;
}

/**
 * Base class for editor widgets, providing read-only handling.
 * @typeParam P - Widget props type.
 */
export class EditorWidget<P> extends Widget<EditorProps<P>> {
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity);

    /**
     * Creates an editor widget.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>) {
        super(props);
    }

    /**
     * An editor initializes late only when its creator asks for it, see {@link EditorProps.lateInit}, as the code that
     * makes an editor may expect it to be ready, e.g. to have its items.
     */
    protected override acceptsLateInit(): boolean {
        return !!(this.options as EditorProps<P>)?.lateInit;
    }

    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get readOnly(): boolean {
        return typeof (this as any)?.get_readOnly === "function" ? !!(this as any).get_readOnly() :
            getElementReadOnly(this.domNode);
    }

    /** Sets whether the editor is read-only. */
    set readOnly(value: boolean) {
        if (typeof (this as any)?.set_readOnly === "function") {
            (this as any).set_readOnly(!!value);
        }
        else if (this.domNode) {
            setElementReadOnly(this.domNode, value);
        }
    }
}
