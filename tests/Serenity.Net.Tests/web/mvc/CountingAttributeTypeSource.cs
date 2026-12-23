using System.Threading;

namespace Serenity.Web;

/// <summary>
/// A type source with assembly attributes that counts how often they are read, and can be changed.
/// </summary>
internal sealed class CountingAttributeTypeSource(params Attribute[] attributes) : ITypeSource, IChangeTokenProvider
{
    private CancellationTokenSource cts = new();

    public Attribute[] Attributes { get; set; } = attributes;
    public int ReadCount { get; private set; }

    // counts when it is enumerated, like the real type source, which creates the attributes then
    public IEnumerable<Attribute> GetAssemblyAttributes(Type attributeType)
    {
        ReadCount++;
        foreach (var attribute in Attributes)
            yield return attribute;
    }

    public IEnumerable<Type> GetTypes() => [];
    public IEnumerable<Type> GetTypesWithInterface(Type interfaceType) => [];
    public IEnumerable<Type> GetTypesWithAttribute(Type attributeType) => [];

    public IChangeToken GetChangeToken() => new CancellationChangeToken(cts.Token);

    public void Change(params Attribute[] attributes)
    {
        Attributes = attributes;
        var old = cts;
        cts = new CancellationTokenSource();
        old.Cancel();
        old.Dispose();
    }
}
