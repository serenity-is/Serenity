namespace Serenity.Testing;

public class TestServicesTests
{
    private sealed class SyncService(Action disposed) : IDisposable
    {
        public void Dispose() => disposed();
    }

    private sealed class AsyncService(Action disposed) : IAsyncDisposable
    {
        public ValueTask DisposeAsync()
        {
            disposed();
            return ValueTask.CompletedTask;
        }
    }

    [Fact]
    public void Using_Disposes_The_Services_After_The_Action()
    {
        var disposed = 0;
        TestServices.Using(services =>
        {
            services.AddSingleton(_ => new SyncService(() => disposed++));
            services.AddSingleton(_ => new AsyncService(() => disposed++));
        }, provider =>
        {
            provider.GetRequiredService<SyncService>();
            provider.GetRequiredService<AsyncService>();
            Assert.Equal(0, disposed);
        });

        Assert.Equal(2, disposed);
    }

    [Fact]
    public void Using_Disposes_The_Services_When_The_Action_Fails()
    {
        var disposed = 0;
        Assert.Throws<InvalidOperationException>(() => TestServices.Using(
            services => services.AddSingleton(_ => new SyncService(() => disposed++)),
            provider =>
            {
                provider.GetRequiredService<SyncService>();
                throw new InvalidOperationException();
            }));

        Assert.Equal(1, disposed);
    }

    [Fact]
    public async Task UsingAsync_Disposes_The_Services_After_The_Action()
    {
        var disposed = 0;
        await TestServices.UsingAsync(services =>
        {
            services.AddSingleton(_ => new SyncService(() => disposed++));
            services.AddSingleton(_ => new AsyncService(() => disposed++));
        }, async provider =>
        {
            await Task.Yield();
            provider.GetRequiredService<SyncService>();
            provider.GetRequiredService<AsyncService>();
            Assert.Equal(0, disposed);
        });

        Assert.Equal(2, disposed);
    }
}
