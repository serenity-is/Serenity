namespace Serenity.Extensions;

public partial class EnumSelectFormatterAttribute
{
    /// <summary>
    /// Creates a new instance of the <c>EnumSelectFormatterAttribute</c> class for an enum or a
    /// <see cref="StringEnum"/> type, setting <see cref="EnumKey"/> to its key, so it does not have to be written
    /// by hand, e.g. when the key is inferred from a module attribute.
    /// </summary>
    /// <param name="enumType">The enum or string enumeration type.</param>
    /// <exception cref="ArgumentNullException"><paramref name="enumType"/> is null.</exception>
    /// <exception cref="ArgumentOutOfRangeException"><paramref name="enumType"/> is neither an enum nor a string enumeration.</exception>
    public EnumSelectFormatterAttribute(Type enumType)
        : this()
    {
        ArgumentNullException.ThrowIfNull(enumType);

        if (!enumType.IsEnum && !StringEnum.IsStringEnum(enumType))
            throw new ArgumentOutOfRangeException(nameof(enumType),
                $"{enumType.FullName} is neither an enum nor a {nameof(StringEnum)} type!");

        EnumKey = EnumMapper.GetEnumTypeKey(enumType);
    }
}
