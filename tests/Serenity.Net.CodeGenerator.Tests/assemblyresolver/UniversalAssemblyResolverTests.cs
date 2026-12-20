using ICSharpCode.Decompiler;
using System.Threading;

namespace Serenity.CodeGenerator;

public class UniversalAssemblyResolverTests
{
    [Fact]
    public async Task Resolve_Can_Be_Called_From_Several_Threads()
    {
        using var module = UniversalAssemblyResolver.LoadMainModule(
            typeof(UniversalAssemblyResolverTests).Assembly.Location, throwOnError: false);
        var references = module.AssemblyReferences.ToArray();

        const int threads = 8;
        using var barrier = new Barrier(threads);
        var results = await Task.WhenAll(Enumerable.Range(0, threads).Select(_ => Task.Factory.StartNew(() =>
        {
            barrier.SignalAndWait();
            return references.Select(x => module.AssemblyResolver.Resolve(x)).ToArray();
        }, TestContext.Current.CancellationToken, TaskCreationOptions.LongRunning, TaskScheduler.Default)));

        Assert.Contains(results[0], x => x != null);
        // each assembly is read once, so all the threads have the same one
        Assert.All(results, x => Assert.Equal(results[0], x, ReferenceEqualityComparer.Instance));
    }
}
