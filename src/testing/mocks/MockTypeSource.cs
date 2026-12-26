namespace Serenity.Testing;

public class MockTypeSource : ITypeSource
{
    private readonly Type[] types;
    private readonly Attribute[] attributes;

    public MockTypeSource(params Type[] types)
    {
        this.types = types ?? throw new ArgumentNullException(nameof(types));
        attributes = [];
    }

    public MockTypeSource(Attribute[] attributes)
    {
        this.attributes = attributes ?? throw new ArgumentNullException(nameof(attributes));
        types = [];
    }

    public MockTypeSource(Type[] types, Attribute[] attributes)
    {
        this.types = types ?? throw new ArgumentNullException(nameof(types));
        this.attributes = attributes ?? throw new ArgumentNullException(nameof(attributes));
    }

    public IEnumerable<Attribute> GetAssemblyAttributes(Type attributeType)
    {
        ArgumentNullException.ThrowIfNull(attributeType);

        return attributes.Where(attributeType.IsInstanceOfType);
    }

    public IEnumerable<Type> GetTypes()
    {
        return types;
    }

    public IEnumerable<Type> GetTypesWithAttribute(Type attributeType)
    {
        return types.Where(x => x.GetCustomAttributes(attributeType).Any());
    }

    public IEnumerable<Type> GetTypesWithInterface(Type interfaceType)
    {
        return types.Where(interfaceType.IsAssignableFrom);
    }
}