import { getWindowLocation, informationDialog, PropertyPanel, resolveUrl, serviceCall, toggleClass } from "@serenity-is/corelib";
import { ForgotPasswordForm } from "../../ServerTypes/Extensions/ForgotPasswordForm";
import { ForgotPasswordFormTexts } from "../../ServerTypes/Extensions/ForgotPasswordFormTexts";
import { ForgotPasswordRequest } from "../../ServerTypes/Extensions/ForgotPasswordRequest";
import { AccountPanelTitle } from "../AccountPanelTitle";

export default function pageInit() {
    const panel = new ForgotPasswordPanel({ element: "#PanelDiv" });
    toggleClass(panel.domNode, "s-full-page justify-content-center s-Form", true);
    return panel.initAsync();
}

export class ForgotPasswordPanel<P = {}> extends PropertyPanel<ForgotPasswordRequest, P> {

    protected override getFormKey() { return ForgotPasswordForm.formKey; }

    protected submitClick() {
        if (!this.validateForm())
            return;

        const request = this.getSaveEntity();
        serviceCall({
            url: resolveUrl('~/Account/ForgotPassword'),
            request: request,
            onSuccess: () => {
                informationDialog(ForgotPasswordFormTexts.SuccessMessage, () => {
                    getWindowLocation().href = resolveUrl('~/');
                });
            }
        });
    }

    protected override renderContents(): any {
        const id = this.useIdPrefix();
        return (
            <div class="s-container-tight">
                <AccountPanelTitle />
                <div class="s-Panel p-4">
                    <h5 class="text-center mb-4">{ForgotPasswordFormTexts.FormTitle}</h5>
                    <p class="text-center">{ForgotPasswordFormTexts.FormInfo}</p>
                    <form id={id.Form} action="">
                        <div id={id.PropertyGrid}></div>
                        <button id={id.SubmitButton} type="submit" class="btn btn-primary mx-8 w-100"
                            onClick={e => { e.preventDefault(); this.submitClick() }}>
                            {ForgotPasswordFormTexts.SubmitButton}
                        </button>
                    </form>
                </div>
            </div>
        );
    }
}