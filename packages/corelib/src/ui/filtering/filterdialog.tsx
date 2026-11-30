import { cancelDialogButton, FilterPanelTexts, notifyError, nsSerenity, okDialogButton, nowOrThen } from "../../base";
import { BaseDialog } from "../dialogs/basedialog";
import { WidgetProps } from "../widgets/widget";
import { FilterPanel } from "./filterpanel";
import { Attributes } from "../../types/attributes";

/**
 * A dialog that hosts a {@link FilterPanel} for editing filters.
 * @typeParam P - Widget props type.
 */
export class FilterDialog<P = {}> extends BaseDialog<P> {
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity, [Attributes.deferInit("optional")]);

    declare private filterPanel: FilterPanel;

    /**
     * Creates a filter dialog.
     * @param props - Widget props.
     */
    constructor(props: WidgetProps<P>) {
        super(props);

        if (!this.usesDeferredInit)
            this.#sharedInit();
    }

    /**
     * Initializes a dialog that defers its initialization (see Widget.isDeferredInit): its contents, and then what the
     * constructor does for the others.
     */
    protected override deferredInit(): void | PromiseLike<void> {
        return nowOrThen(super.deferredInit(), () => this.domNode ? this.#sharedInit() : undefined);
    }

    /**
     * The initialization that the constructor does, or {@link deferredInit} for a dialog that defers it, which needs
     * the contents: the filter panel and the title. It is private, so that a subclass can't override it, which would run in the constructor of this class,
     * before the subclass's own fields are initialized.
     */
    #sharedInit(): void {
        // init, as a panel that defers its initialization has its rows once init returns
        this.filterPanel = new FilterPanel({ element: this.findById('FilterPanel') }).init();
        this.filterPanel.showInitialLine = true;
        this.filterPanel.showSearchButton = false;
        this.filterPanel.updateStoreOnReset = false;

        this.dialogTitle = FilterPanelTexts.DialogTitle;
    }

    /**
     * Returns the filter panel.
     * @returns The filter panel.
     */
    get_filterPanel(): FilterPanel {
        return this.filterPanel;
    }

    /**
     * Renders the dialog contents with the filter panel.
     * @returns The rendered content.
     */
    protected override renderContents(): any {
        return <div id={this.useIdPrefix().FilterPanel} />
    }

    /**
     * Returns the dialog options.
     * @returns Dialog options.
     */
    protected override getDialogOptions() {
        const opt = super.getDialogOptions();
        opt.fullScreen = "lg-down";
        return opt;
    }

    /**
     * Returns the dialog buttons.
     * @returns Dialog button definitions.
     */
    protected override getDialogButtons() {
        return [
            okDialogButton({
                click: (e) => {
                    this.filterPanel.search();
                    if (this.filterPanel.hasErrors) {
                        e.preventDefault();
                        notifyError(FilterPanelTexts.FixErrorsMessage, '', null);
                        return;
                    }
                }
            }),
            cancelDialogButton()
        ];
    }
}
