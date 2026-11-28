import { proxyTexts } from "@serenity-is/corelib";

export const AdministrationDbTexts: {
    asKey(): typeof AdministrationDbTexts;
    asTry(): typeof AdministrationDbTexts;
    Language: {
        asKey(): typeof AdministrationDbTexts.Language;
        asTry(): typeof AdministrationDbTexts.Language;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly LanguageId: string;
        readonly LanguageName: string;
    };
    Role: {
        asKey(): typeof AdministrationDbTexts.Role;
        asTry(): typeof AdministrationDbTexts.Role;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly RoleId: string;
        readonly RoleName: string;
    };
    RolePermission: {
        asKey(): typeof AdministrationDbTexts.RolePermission;
        asTry(): typeof AdministrationDbTexts.RolePermission;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly PermissionKey: string;
        readonly RoleId: string;
        readonly RoleName: string;
        readonly RolePermissionId: string;
    };
    User: {
        asKey(): typeof AdministrationDbTexts.User;
        asTry(): typeof AdministrationDbTexts.User;
        readonly DisplayName: string;
        readonly Email: string;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly InsertDate: string;
        readonly InsertUserId: string;
        readonly IsActive: string;
        readonly LastDirectoryUpdate: string;
        readonly NormalizedEmail: string;
        readonly NormalizedUsername: string;
        readonly Password: string;
        readonly PasswordConfirm: string;
        readonly PasswordHash: string;
        readonly PasswordSalt: string;
        readonly Roles: string;
        readonly Source: string;
        readonly UpdateDate: string;
        readonly UpdateUserId: string;
        readonly UserId: string;
        readonly UserImage: string;
        readonly Username: string;
    };
    UserPermission: {
        asKey(): typeof AdministrationDbTexts.UserPermission;
        asTry(): typeof AdministrationDbTexts.UserPermission;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly Granted: string;
        readonly PermissionKey: string;
        readonly User: string;
        readonly UserId: string;
        readonly UserPermissionId: string;
        readonly Username: string;
    };
    UserRole: {
        asKey(): typeof AdministrationDbTexts.UserRole;
        asTry(): typeof AdministrationDbTexts.UserRole;
        readonly EntityPlural: string;
        readonly EntitySingular: string;
        readonly RoleId: string;
        readonly RoleName: string;
        readonly User: string;
        readonly UserId: string;
        readonly UserRoleId: string;
        readonly Username: string;
    };
} = /*#__PURE__*/ proxyTexts({}, 'Db.Administration.', {
    Language: {},
    Role: {},
    RolePermission: {},
    User: {},
    UserPermission: {},
    UserRole: {}
}) as any;