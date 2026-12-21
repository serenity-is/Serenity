import { getWindowLocation, informationDialog, PropertyPanel, resolveUrl, serviceCall, TransformInclude, WidgetProps } from "@serenity-is/corelib";
import { ExtensionsTexts } from "../../ServerTypes/Extensions/ExtensionsTexts";
import { ResetPasswordForm } from "../../ServerTypes/Extensions/ResetPasswordForm";
import { ResetPasswordFormTexts } from "../../ServerTypes/Extensions/ResetPasswordFormTexts";
import { ResetPasswordRequest } from "../../ServerTypes/Extensions/ResetPasswordRequest";
import { ResetPasswordResponse } from "../../ServerTypes/Extensions/ResetPasswordResponse";
import { nsExtensions } from "../../ServerTypes/Namespaces";
import { AccountPanelTitle } from "../AccountPanelTitle";
import { addPasswordStrengthIndicator } from "../PasswordStrength/PasswordStrengthIndicator";
import { addPasswordStrengthValidation } from "../PasswordStrength/PasswordStrengthValidation";

export default function pageInit(opt: ResetPasswordOptions) {
    return new ResetPasswordPanel({ element: '#PanelDiv', class: 's-full-page justify-content-center s-Form', ...opt }).initAsync();
}

export interface ResetPasswordOptions extends TransformInclude<typeof nsExtensions> {
    token: string;
    minPasswordLength: number;
}

export class ResetPasswordPanel extends PropertyPanel<ResetPasswordRequest, ResetPasswordOptions> {

    protected override getFormKey() { return ResetPasswordForm.formKey; }

    private form = new ResetPasswordForm(this);
    declare private tokenInput: HTMLInputElement;

    protected override async deferredInit() {
        await super.deferredInit();

        this.form.NewPassword.domNode.setAttribute("autocomplete", "new-password");
        this.form.ConfirmPassword.domNode.setAttribute("autocomplete", "new-password");
        addPasswordStrengthValidation(this.form.NewPassword, this.uniqueName);
        addPasswordStrengthIndicator(this.form.NewPassword, { confirm: this.form.ConfirmPassword });

        this.form.ConfirmPassword.addValidationRule(this.uniqueName, e => {
            if (this.form.ConfirmPassword.value !== this.form.NewPassword.value)
                return ExtensionsTexts.Validation.PasswordConfirmMismatch;
        });
    }

    submitClick() {
        if (!this.validateForm())
            return;

        const request = this.getSaveEntity();
        request.Token = this.tokenInput.value;
        serviceCall({
            url: resolveUrl('~/Account/ResetPassword'),
            request: request,
            onSuccess: (response: ResetPasswordResponse) => {
                if (response.RedirectHome)
                    getWindowLocation().href = resolveUrl('~/')
                else
                    informationDialog(ResetPasswordFormTexts.Success, () => {
                        getWindowLocation().href = resolveUrl('~/Account/Login');
                    });
            }
        });
    }

    protected override renderContents(): any {
        const id = this.useIdPrefix();
        return (
            <div class="s-container-tight s-new-password-page">
                <AccountPanelTitle />
                <div class="s-Panel p-4">
                    <h5 class="text-center mb-4">{ResetPasswordFormTexts.FormTitle}</h5>
                    <form id={id.Form} action="">
                        <div id={id.PropertyGrid}></div>
                        <button id={id.SubmitButton} type="submit" class="btn btn-primary mx-8 w-100"
                            onClick={e => { e.preventDefault(); this.submitClick(); }}>
                            {ResetPasswordFormTexts.SubmitButton}
                        </button>
                        <input type="hidden" value={this.options.token} ref={el => this.tokenInput = el} />
                    </form>
                </div>
            </div>
        );
    }
}