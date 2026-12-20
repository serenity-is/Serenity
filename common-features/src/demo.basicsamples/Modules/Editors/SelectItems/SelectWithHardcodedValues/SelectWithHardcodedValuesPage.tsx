import { Attributes, ComboboxEditor, EditorProps, PropertyDialog, WidgetProps, notifySuccess } from "@serenity-is/corelib";
import { HardcodedValuesForm } from "../../../ServerTypes/Demo";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";
import { SampleInfo } from "../../../sample-info";

export default async function pageInit() {
    const inForm = <div /> as HTMLElement;
    const inPage = <div class="col-md-6 d-grid gap-1"><label>Created in the page</label></div> as HTMLElement;
    const input = <input type="hidden" /> as HTMLInputElement;

    document.getElementById("PanelDiv").append(
        <div class="card p-4 mb-3">
            <div class="row gy-3">
                {inPage}
                <div class="col-md-6 d-grid gap-1">
                    <label>Created on an input</label>
                    {input}
                </div>
            </div>
        </div>,
        inForm
    );

    // here the editor creates its input, which is added to where the callback tells
    new HardcodedValuesEditor({ element: el => inPage.append(el) });

    // and here it is created on an input that is there already
    new HardcodedValuesEditor({ element: input });

    // the panel hides the other contents of its container, so it has one of its own
    const dlg = await new HardcodedValuesDialog({ element: el => inForm.append(el) }).initAsync();
    dlg.dialogOpen();
    dlg.element.findFirst('.field.SomeValue .editor').tryGetWidget(ComboboxEditor)?.openDropdown();

    return <SampleInfo sources={["HardcodedValuesForm.cs"]}>
        <p>An editor that adds its items in code, for the ones that are not in a database, or that the code knows. It can be
            used in a page, and in a form by its attribute.</p>
    </SampleInfo>;
}

/**
 * Our select editor with hardcoded values.
 * 
 * When you define a new editor type, make sure you build
 * and transform templates for it to be available 
 * in server side forms, e.g. [HardCodedValuesEditor]
 */
export class HardcodedValuesEditor<P = {}> extends ComboboxEditor<P, any> {
    static override[Symbol.typeInfo] = this.registerEditor(nsDemoBasicSamples);

    constructor(props: EditorProps<P>) {
        super(props);

        // add option accepts a key (id) value and display text value
        this.addOption("key1", "Text 1");
        this.addOption("key2", "Text 2");

        // you may also use addItem which accepts a Select2Item parameter
        this.addItem({
            id: "key3",
            text: "Text 3"
        });

        // don't let selecting this one (disabled)
        this.addItem({
            id: "key4",
            text: "Text 4",
            disabled: true
        });
    }
}

export class HardcodedValuesDialog<P = {}> extends PropertyDialog<any, P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples, [Attributes.staticPanel]);

    protected override getFormKey() { return HardcodedValuesForm.formKey; }

    protected form = new HardcodedValuesForm(this);

    constructor(props: WidgetProps<P>) {
        super(props);

        this.dialogTitle = "Please select some value";
    }

    protected override async deferredInit() {
        await super.deferredInit();

        this.form.SomeValue.changeSelect2(() => {
            notifySuccess("You selected item with key: " + this.form.SomeValue.value);
        });
    }
}