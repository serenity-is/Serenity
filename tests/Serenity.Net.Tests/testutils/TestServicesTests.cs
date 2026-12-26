using System.Threading;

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

    /// <summary>One whose callbacks only run on the thread that is blocked meanwhile.</summary>
    private sealed class BlockedContext : SynchronizationContext
    {
        public override void Post(SendOrPostCallback d, object state) { }
    }

    private sealed class SlowService(Action disposed) : IAsyncDisposable
    {
        public async ValueTask DisposeAsync()
        {
            await Task.Delay(1);
            disposed();
        }
    }

    [Fact]
    public async Task Using_Does_Not_Wait_For_The_Blocked_Thread()
    {
        var disposed = 0;
        var kept = false;
        var run = Task.Run(() =>
        {
            var context = new BlockedContext();
            SynchronizationContext.SetSynchronizationContext(context);
            try
            {
                TestServices.Using(services => services.AddSingleton(_ => new SlowService(() => disposed++)),
                    provider => provider.GetRequiredService<SlowService>());
                kept = SynchronizationContext.Current == context;
            }
            finally
            {
                SynchronizationContext.SetSynchronizationContext(null);
            }
        }, TestContext.Current.CancellationToken);

        await run.WaitAsync(TimeSpan.FromSeconds(10), TestContext.Current.CancellationToken);
        Assert.Equal(1, disposed);
        Assert.True(kept);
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
