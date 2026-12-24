namespace Serenity.Extensions.Entities;

/// <summary>
/// Row for user preferences.
/// </summary>
[DefaultConnection, Module("Common"), TableName("UserPreferences")]
[DisplayText("User Preferences"), InstanceName("User Preference")]
[ReadPermission(SpecialPermissionKeys.LoggedIn)]
[ModifyPermission(SpecialPermissionKeys.LoggedIn)]
// everyone may read it, but only the services check that the preference is of the user
[EntityQuery(EntityQueryMode.Disabled)]
[DataAuditLog(false)]
public sealed class UserPreferenceRow : Row<UserPreferenceRow.RowFields>, IIdRow, INameRow
{
    /// <summary>
    /// The user preference ID.
    /// </summary>
    [DisplayText("ID"), Identity, IdProperty]
    public int? UserPreferenceId { get => fields.UserPreferenceId[this]; set => fields.UserPreferenceId[this] = value; }

    /// <summary>
    /// The ID of the user the preference belongs to.
    /// </summary>
    [DisplayText("User ID"), UserIdFieldType]
    public object? UserId { get => fields.UserId.AsObject(this); set => fields.UserId.AsObject(this, value); }

    /// <summary>
    /// The preference type.
    /// </summary>
    [DisplayText("Preference Type"), Size(50), NotNull]
    public string? PreferenceType { get => fields.PreferenceType[this]; set => fields.PreferenceType[this] = value; }

    /// <summary>
    /// The preference name.
    /// </summary>
    [DisplayText("Name"), Size(100), NotNull, QuickSearch, NameProperty]
    public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

    /// <summary>
    /// The preference value.
    /// </summary>
    [DisplayText("Value")]
    public string? Value { get => fields.Value[this]; set => fields.Value[this] = value; }

    /// <summary>
    /// The fields of the <see cref="UserPreferenceRow"/>.
    /// </summary>
    public class RowFields : RowFieldsBase
    {
        /// <summary>
        /// The user preference ID field.
        /// </summary>
        public readonly Int32Field UserPreferenceId = null!;

        /// <summary>
        /// The ID of the user the preference belongs to.
        /// </summary>
        public readonly Field UserId = null!;

        /// <summary>
        /// The preference type field.
        /// </summary>
        public readonly StringField PreferenceType = null!;

        /// <summary>
        /// The preference name field.
        /// </summary>
        public readonly StringField Name = null!;

        /// <summary>
        /// The preference value field.
        /// </summary>
        public readonly StringField Value = null!;
    }
}