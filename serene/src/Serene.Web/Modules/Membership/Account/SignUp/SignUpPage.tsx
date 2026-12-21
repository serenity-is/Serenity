import { getWindowLocation, informationDialog, PropertyPanel, resolveUrl, serviceCall } from "@serenity-is/corelib";
import { addPasswordStrengthIndicator, addPasswordStrengthValidation } from "@serenity-is/extensions";
import { MembershipValidationTexts, SignUpForm, SignUpRequest, SignUpResponse } from "../../../ServerTypes/Membership";
import { SignUpFormTexts } from "../../../ServerTypes/Texts/SignUpFormTexts";
import { AccountPanelTitle } from "../AccountPanelTitle";

export default function pageInit(opt: any) {
    return new SignUpPanel({ element: '#SignUpPanel', ...opt }).initAsync();
}

class SignUpPanel extends PropertyPanel<SignUpRequest, any> {

    protected override getFormKey() { return SignUpForm.formKey; }

    private form = new SignUpForm(this);

    protected override async deferredInit() {
        await super.deferredInit();

        this.form.Email.element.attr("autocomplete", "off");
        this.form.Password.element.attr("autocomplete", "new-password");
        this.form.ConfirmPassword.element.attr("autocomplete", "new-password");

        this.form.ConfirmEmail.addValidationRule(this.uniqueName, e => {
            if (this.form.ConfirmEmail.value !== this.form.Email.value) {
                return MembershipValidationTexts.EmailConfirm;
            }
        });

        addPasswordStrengthValidation(this.form.Password, this.uniqueName);
        addPasswordStrengthIndicator(this.form.Password, {
            confirm: this.form.ConfirmPassword,
            userInputs: () => [this.form.DisplayName.value, this.form.Email.value]
        });

        this.form.ConfirmPassword.addValidationRule(this.uniqueName, e => {
            if (this.form.ConfirmPassword.value !== this.form.Password.value) {
                return MembershipValidationTexts.PasswordConfirmMismatch;
            }
        });
    }

    submitClick() {
        if (!this.validateForm()) {
            return;
        }

        const request = this.propertyGrid.save();
        delete request.ConfirmEmail;
        delete request.ConfirmPassword;

        serviceCall({
            url: resolveUrl('~/Account/SignUp'),
            request: request,
            onSuccess: (response: SignUpResponse) => {
                informationDialog(SignUpFormTexts.Success, () => {
                    getWindowLocation().href = resolveUrl('~/');
                });
            }
        });
    }

    protected override renderContents() {
        const id = this.useIdPrefix();
        this.element.empty().append(<>
            <AccountPanelTitle />

            <div class="s-Panel p-4">
                <h5 class="text-center my-4">{SignUpFormTexts.FormTitle}</h5>
                <p id={id.FormInfo} class="text-center">{SignUpFormTexts.FormInfo}</p>

                <form id={id.Form} action="" autocomplete="off">
                    <input autocomplete="false" name="hidden" type="text" style={{display: "none"}} />
                    <div id={id.PropertyGrid}></div>
                    <div class="px-field">
                        <button id={id.SubmitButton} type="submit" class="btn btn-primary my-4 w-100"
                            onClick={e => { e.preventDefault(); this.submitClick(); }}>
                            {SignUpFormTexts.SubmitButton}
                        </button>
                    </div>
                </form>
            </div>
        </>)
    }
}
