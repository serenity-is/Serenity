using Serenity.Data.Schema;

namespace Serenity.CodeGenerator;

public class SchemaHelper
{
    public static ISchemaProvider GetSchemaProvider(string serverType)
    {
        var providerType = Type.GetType("Serenity.Data.Schema." + serverType + "SchemaProvider, Serenity.Net.Services") ??
            Type.GetType("Serenity.Data.Schema." + serverType + "SchemaProvider, SerenityData");
        if (providerType == null || !typeof(ISchemaProvider).GetTypeInfo().IsAssignableFrom(providerType))
            throw new ArgumentOutOfRangeException(nameof(serverType), serverType, "Unknown server type");

        return (ISchemaProvider)Activator.CreateInstance(providerType)!;
    }

    public static string SqlTypeNameToFieldType(string sqlTypeName, int size, out string? dataType)
    {
        return SqlTypeNames.ToFieldType(sqlTypeName, size, out dataType);
    }
}
