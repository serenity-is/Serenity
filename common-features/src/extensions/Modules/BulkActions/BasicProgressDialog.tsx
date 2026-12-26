import { BaseDialog, Dialog, DialogTexts, WidgetProps } from "@serenity-is/corelib";
import { BasicProgressDialogTexts } from "../ServerTypes/Extensions/BasicProgressDialogTexts";
import { nsExtensions } from "../ServerTypes/Namespaces";

export class BasicProgressDialog<P = {}> extends BaseDialog<P> {
    static override[Symbol.typeInfo] = this.registerClass(nsExtensions);

    declare private progressBar: HTMLElement;

    constructor(props?: WidgetProps<P>) {
        super(props);

        this.dialogTitle = BasicProgressDialogTexts.PleaseWait;
    }

    declare public cancelled: boolean;

    public get max(): number {
        return parseInt(this.progressBar.ariaValueMax, 10);
    }

    public set max(value: number) {
        this.progressBar.ariaValueMax = (value || 100).toString();
    }

    public get value(): number {
        return parseInt(this.progressBar.ariaValueNow, 10);
    }

    public set value(value: number) {
        this.progressBar.ariaValueNow = (value || 0).toString();
        this.progressBar.textContent = value + ' / ' + this.max;
        this.progressBar.style.width = (((value || 0) / (this.max || 100)) * 100) + '%';
    }

    public get title(): string {
        return this.dialogTitle;
    }

    public set title(value: string) {
        if (this.domNode) // it may be closed before the action ends
            this.dialogTitle = value;
    }

    declare public cancelTitle: string;

    protected override getDialogButtons() {
        return [{
            text: DialogTexts.CancelButton,
            class: 'btn btn-danger',
            click: () => {
                this.cancelled = true;
                Dialog.getInstance(this.domNode)?.getFooterNode()?.querySelectorAll('button')?.forEach((el: HTMLElement) => {
                    el.setAttribute('disabled', 'disabled');
                    el.style.opacity = '0.5';
                });

                this.dialogTitle = this.cancelTitle?.trim() || BasicProgressDialogTexts.CancelTitle;
            }
        }];
    }

    protected override getDialogOptions() {
        const opt = super.getDialogOptions();
        opt.width = 600;
        // the user stops the action with the cancel button, which waits for the active requests
        opt.closeButton = false;
        opt.closeOnEscape = false;
        return opt;
    }

    protected override initDialog() {
        super.initDialog();
        const close = this.domNode.closest('.ui-dialog')?.querySelector('.ui-dialog-titlebar-close') as HTMLElement;
        close && (close.hidden = true);
    }

    protected override onDialogClose(result?: string) {
        // if it is closed in another way, e.g. with the back button of the browser, the action stops as well
        if (result !== "done")
            this.cancelled = true;
        super.onDialogClose(result);
    }

    protected override renderContents(): any {
        const id = this.useIdPrefix();
        return (
            <div class="s-DialogContent s-BasicProgressDialogContent">
                <div id={id.StatusText} class="status-text" ></div>
                <div id={id.Progress} class="progress" style={{ height: "1.5rem" }}>
                    <div id={id.ProgressBar} class="progress-bar" aria-valuenow={0} aria-valuemin={0} aria-valuemax={100} ref={el => this.progressBar = el}></div>
                </div>
            </div>
        );
    }
}