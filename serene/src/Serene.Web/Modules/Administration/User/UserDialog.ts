import { EditorUtils, EntityDialog } from "@serenity-is/corelib";
import { addPasswordStrengthIndicator, addPasswordStrengthValidation, type PasswordStrengthIndicatorElement } from "@serenity-is/extensions";
import { UserDialogTexts, UserForm, UserRow, UserService } from "../../ServerTypes/Administration";
import { MembershipValidationTexts } from "../../ServerTypes/Membership/MembershipValidationTexts";
import { nsAdministration } from "../../ServerTypes/Namespaces";
import { UserPermissionDialog } from "../UserPermission/UserPermissionDialog";

export class UserDialog extends EntityDialog<UserRow, any> {
    static override[Symbol.typeInfo] = this.registerClass(nsAdministration);

    protected override getFormKey() { return UserForm.formKey; }
    protected override getIdProperty() { return UserRow.idProperty; }
    protected override getIsActiveProperty() { return UserRow.isActiveProperty; }
    protected override getLocalTextPrefix() { return UserRow.localTextPrefix; }
    protected override getNameProperty() { return UserRow.nameProperty; }
    protected override getService() { return UserService.baseUrl; }

    protected form = new UserForm(this);
    declare private passwordIndicator: PasswordStrengthIndicatorElement;

    protected override async deferredInit() {
        await super.deferredInit();

        this.form.Password.change(() => {
            EditorUtils.setRequired(this.form.PasswordConfirm, this.form.Password.value.length > 0);
        });

        addPasswordStrengthValidation(this.form.Password, this.uniqueName);
        this.passwordIndicator = addPasswordStrengthIndicator(this.form.Password, {
            confirm: this.form.PasswordConfirm,
            userInputs: () => [this.form.Username.value, this.form.DisplayName.value, this.form.Email.value]
        });

        this.form.PasswordConfirm.addValidationRule(this.uniqueName, e => {
            if (this.form.Password.value != this.form.PasswordConfirm.value)
                return MembershipValidationTexts.PasswordConfirmMismatch;
        });
    }

    protected override getToolbarButtons() {
        let buttons = super.getToolbarButtons();

        buttons.push({
            title: UserDialogTexts.EditPermissionsButton,
            action: 'edit-permissions',
            cssClass: 'edit-permissions-button',
            icon: 'fa-lock text-green',
            disabled: () => this.isNewOrDeleted(),
            onClick: () => {
                UserPermissionDialog({
                    userID: this.entity.UserId,
                    username: this.entity.Username
                });
            }
        });

        return buttons;
    }

    protected override afterLoadEntity() {
        super.afterLoadEntity();

        // these fields are only required in new record mode
        this.form.Password.element.toggleClass('required', this.isNew())
            .closest('.field').findFirst('sup').toggle(this.isNew());
        this.form.PasswordConfirm.element.toggleClass('required', this.isNew())
            .closest('.field').findFirst('sup').toggle(this.isNew());
        this.passwordIndicator?.update();
    }
}
