import { EntityDialog } from "@serenity-is/corelib";
import { RoleForm, RolePermissionDialogTexts, RoleRow, RoleService } from "../../ServerTypes/Administration";
import { nsAdministration } from "../../ServerTypes/Namespaces";
import { RolePermissionDialog } from "../RolePermission/RolePermissionDialog";

const editPermissions = "edit-permissions";

export class RoleDialog extends EntityDialog<RoleRow, any> {
    static override[Symbol.typeInfo] = this.registerClass(nsAdministration);

    protected override getFormKey() { return RoleForm.formKey; }
    protected override getIdProperty() { return RoleRow.idProperty; }
    protected override getLocalTextPrefix() { return RoleRow.localTextPrefix; }
    protected override getNameProperty() { return RoleRow.nameProperty; }
    protected override getService() { return RoleService.baseUrl; }

    protected form = new RoleForm(this);

    protected override getToolbarButtons() {
        let buttons = super.getToolbarButtons();

        buttons.push({
            title: RolePermissionDialogTexts.EditButton,
            action: editPermissions,
            cssClass: editPermissions,
            icon: 'fa-lock text-green',
            disabled: () => this.isNewOrDeleted(),
            onClick: () => {
                RolePermissionDialog({
                    roleID: this.entity.RoleId,
                    roleName: this.entity.RoleName
                });
            }
        });

        return buttons;
    }
}