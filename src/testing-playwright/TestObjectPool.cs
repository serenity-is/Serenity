namespace Serenity.Testing.Playwright;

using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;

/// <summary>
/// A pool of objects that are expensive to create. A returned object is leased again before a new one is created, and at
/// most <see cref="MaxSize"/> of them exist.
/// </summary>
/// <typeparam name="T">The type of the objects.</typeparam>
public class TestObjectPool<T> : IDisposable, ITestObjectPool<T> where T : class
{
    private readonly Lock sync = new();
    private readonly Lock factorySync = new();
    private readonly Queue<T> pool = new();
    private readonly HashSet<T> leased = new(ReferenceEqualityComparer.Instance);
    // completed and replaced when a waiting lease should look at the pool again
    private TaskCompletionSource changed = NewSignal();
    private bool disposed;
    // the pooled and leased ones, and the ones that are being created
    private int totalItems;
    private int maxSize = int.MaxValue;

    /// <summary>The most objects that exist at a time.</summary>
    /// <exception cref="ArgumentOutOfRangeException">The value is not positive, so a lease would wait forever.</exception>
    public int MaxSize
    {
        get => maxSize;
        set
        {
            ArgumentOutOfRangeException.ThrowIfNegativeOrZero(value);
            maxSize = value;
        }
    }

    /// <summary>How long a lease waits for an object. Zero, the default, is without a limit.</summary>
    public TimeSpan LeaseTimeout { get; set; } = TimeSpan.Zero;

    /// <summary>Creates an object. It is not called by two threads at the same time.</summary>
    public Func<T> ItemFactory { get; set; } = () => Activator.CreateInstance<T>();

    public void Dispose()
    {
        T[] items;
        lock (sync)
        {
            if (disposed)
                return;

            disposed = true;
            items = [.. pool, .. leased];
            pool.Clear();
            leased.Clear();
            SignalChange();
        }

        foreach (var item in items)
            (item as IDisposable)?.Dispose();

        GC.SuppressFinalize(this);
    }

    /// <summary>Leases an object, and waits for one if all are leased.</summary>
    /// <param name="cancellationToken">Ends the wait.</param>
    /// <exception cref="TimeoutException">There was no object in <see cref="LeaseTimeout"/>, or the wait was
    /// cancelled.</exception>
    public T Lease(CancellationToken cancellationToken)
    {
        var watch = Stopwatch.StartNew();
        while (true)
        {
            if (TryLease(out var item, out var change))
                return item;

            try
            {
                if (!change.Wait(GetRemainingTime(watch), cancellationToken))
                    throw NewTimeoutException();
            }
            catch (OperationCanceledException)
            {
                throw NewTimeoutException();
            }
        }
    }

    /// <summary>Leases an object, and waits for one if all are leased, without blocking the thread.</summary>
    /// <exception cref="TimeoutException">There was no object in <see cref="LeaseTimeout"/>.</exception>
    public async Task<T> LeaseAsync()
    {
        var watch = Stopwatch.StartNew();
        while (true)
        {
            if (TryLease(out var item, out var change))
                return item;

            try
            {
                await change.WaitAsync(GetRemainingTime(watch)).ConfigureAwait(false);
            }
            catch (TimeoutException)
            {
                throw NewTimeoutException();
            }
        }
    }

    /// <summary>Returns a leased object to the pool. Does nothing for one that is not leased.</summary>
    /// <param name="item">The object.</param>
    public void Return(T item)
    {
        lock (sync)
        {
            if (disposed || item == null || !leased.Remove(item))
                return;

            pool.Enqueue(item);
            SignalChange();
        }
    }

    private bool TryLease(out T item, out Task change)
    {
        change = null;
        lock (sync)
        {
            ObjectDisposedException.ThrowIf(disposed, typeof(TestObjectPool<>));

            if (pool.TryDequeue(out item))
            {
                leased.Add(item);
                return true;
            }

            if (totalItems >= MaxSize)
            {
                change = changed.Task;
                return false;
            }

            totalItems++;
        }

        item = CreateItem();
        return true;
    }

    // outside of the lock of the pool, so that an object can be returned meanwhile
    private T CreateItem()
    {
        T item;
        try
        {
            lock (factorySync)
                item = ItemFactory() ?? throw new InvalidOperationException("ItemFactory returned null.");
        }
        catch
        {
            lock (sync)
            {
                totalItems--;
                SignalChange();
            }
            throw;
        }

        lock (sync)
        {
            if (!disposed)
            {
                leased.Add(item);
                return item;
            }
        }

        (item as IDisposable)?.Dispose();
        throw new ObjectDisposedException(typeof(TestObjectPool<>).FullName);
    }

    private void SignalChange()
    {
        changed.TrySetResult();
        changed = NewSignal();
    }

    private TimeSpan GetRemainingTime(Stopwatch watch)
    {
        if (LeaseTimeout <= TimeSpan.Zero)
            return Timeout.InfiniteTimeSpan;

        var remaining = LeaseTimeout - watch.Elapsed;
        return remaining > TimeSpan.Zero ? remaining : TimeSpan.Zero;
    }

    private static TaskCompletionSource NewSignal() => new(TaskCreationOptions.RunContinuationsAsynchronously);

    private static TimeoutException NewTimeoutException() => new("Lease operation timed out.");
}
