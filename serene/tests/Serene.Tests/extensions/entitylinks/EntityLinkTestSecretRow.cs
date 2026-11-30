namespace Serenity.Extensions;

/// <summary>A row without a read permission, whose lists are denied.</summary>
[ConnectionKey("Default"), Module("Test"), TableName("Secrets")]
public sealed class EntityLinkTestSecretRow : Row<EntityLinkTestSecretRow.RowFields>, IIdRow
{
    [IdProperty, PrimaryKey]
    public int? SecretId { get => fields.SecretId[this]; set => fields.SecretId[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field SecretId = null!;
    }
}
