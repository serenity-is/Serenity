namespace Serenity.CodeGeneration;

public partial class ServerTypingsGenerator
{
    protected void GeneratePermissionKeys(TypeDefinition type)
    {
        GeneratePermissionKeysFor(type, ScriptNameFor(type));
    }

    private void GeneratePermissionKeysFor(TypeDefinition type, string name)
    {
        cw.Indented("export namespace ");
        sb.Append(name);
        cw.InBrace(delegate
        {
            foreach (var fi in type.FieldsOf().Where(x =>
                x.IsPublic() && x.IsStatic && x.HasConstant() && x.Constant() is string &&
                x.DeclaringType().FullNameOf() == type.FullNameOf() &&
                x.FieldType().FullNameOf() == "System.String"))
            {
                cw.Indented("export const ");
                sb.Append(JSSyntaxRules.ToConstantName(fi.Name));
                sb.Append(" = ");
                sb.Append((fi.Constant() as string).ToDoubleQuoted());
                sb.AppendLine(";");
            }

            if (!type.HasNestedTypes())
                return;

            foreach (var nested in type.NestedTypes())
            {
                if (TypingsUtils.GetAttr(nested, "Serenity.ComponentModel", "TransformIgnoreAttribute") != null)
                    continue;

                sb.AppendLine();
                GeneratePermissionKeysFor(nested, JSSyntaxRules.ToConstantName(nested.Name));
            }
        });
    }
}