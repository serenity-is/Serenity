import { ErrorHandling, getReturnUrl, getWindowLocation, notifyError, parseQueryString, PropertyPanel, resolveUrl, serviceCall } from "@serenity-is/corelib";
import { LoginForm, LoginRequest } from "../../../ServerTypes/Membership";
import { SignUpFormTexts } from "../../../ServerTypes/Texts/SignUpFormTexts";
import { AccountPanelTitle } from "../AccountPanelTitle";
import { LoginFormTexts } from "../../../ServerTypes/Texts/LoginFormTexts";

export default async function pageInit(opt?: { activated: string, activationToken?: string }) {
    const loginPanel = await new LoginPanel({ element: '#LoginPanel', activationToken: opt?.activationToken }).initAsync();

    if (opt?.activated) {
        loginPanel.form.Username.value = opt.activated;
        loginPanel.form.Password.element.getNode().focus();
    }
}

class LoginPanel extends PropertyPanel<LoginRequest, { activationToken?: string }> {

    public readonly form = new LoginForm(this);

    protected override getFormKey() { return LoginForm.formKey; }

    protected loginClick() {
        if (!this.validateForm())
            return;

        const request = this.getSaveEntity();
        if (this.options.activationToken)
            request.ActivationToken = this.options.activationToken;

        serviceCall({
            url: resolveUrl('~/Account/Login'),
            request: request,
            onSuccess: () => {
                this.redirectToReturnUrl();
            },
            onError: response => {

                if (response?.Error?.Code === "RedirectUserTo") {
                    getWindowLocation().href = response.Error.Arguments;
                    return;
                }

                if (response?.Error?.Message?.length) {
                    notifyError(response.Error.Message);
                    this.form.Password.element.getNode().focus();

                    return;
                }

                ErrorHandling.showServiceError(response.Error);
            }
        });

    }

    protected redirectToReturnUrl() {
        getWindowLocation().href = getReturnUrl({ purpose: "login" });
    }

    protected override renderContents() {
        const id = this.useIdPrefix();
        this.element.empty().append(<>
            <AccountPanelTitle />
            <div class="s-Panel p-4">
                <h5 class="text-center my-4">{LoginFormTexts.LoginToYourAccount}</h5>
                {this.options.activationToken ? <p class="text-center">{SignUpFormTexts.ActivateWithPassword}</p> : null}
                <form id={id.Form} action="">
                    <div id={id.PropertyGrid}></div>
                    <div class="px-field">
                        <a class="float-end text-decoration-none" href={resolveUrl('~/Account/ForgotPassword')}>
                            {LoginFormTexts.ForgotPassword}
                        </a>
                    </div>
                    <div class="px-field">
                        <button id={id.LoginButton} type="submit" class="btn btn-primary my-3 w-100"
                            onClick={e => {
                                e.preventDefault();
                                this.loginClick();
                            }}>
                            {LoginFormTexts.SignInButton}
                        </button>
                    </div>
                </form>
            </div>
            <div class="text-center mt-2">
                <a class="text-decoration-none" href={resolveUrl('~/Account/SignUp')}>{LoginFormTexts.SignUpButton}</a>
            </div>
        </>);
    }
}