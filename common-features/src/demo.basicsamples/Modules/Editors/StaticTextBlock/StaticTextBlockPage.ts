import { Attributes, PropertyDialog, WidgetProps } from "@serenity-is/corelib";
import { StaticTextBlockForm } from "../../ServerTypes/Demo";
import { nsDemoBasicSamples } from "../../ServerTypes/Namespaces";

export default function pageInit() {
    new StaticTextBlockDialog({}).dialogOpen();
}

export class StaticTextBlockDialog<P = {}> extends PropertyDialog<any, P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples, [Attributes.staticPanel]);

    protected override getFormKey() { return StaticTextBlockForm.formKey; }

    protected form = new StaticTextBlockForm(this);

    constructor(props: WidgetProps<P>) {
        super(props);

        this.dialogTitle = "A form with static text blocks";
    }

    /**
     * Here we override loadInitialEntity method to set value for "DisplayFieldValue" field.
     * If this was an EntityDialog, your field value would be originating from server side entity.
     */
    protected override loadInitialEntity() {
        this.propertyGrid.load({
            DisplayFieldValue: 'This content comes from <b>the value</b> of <em>DisplayFieldValue</em> field.'
        });
    }
}