using Microsoft.Extensions.Caching.Distributed;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using System.Runtime.ExceptionServices;
using System.Threading;

namespace Serenity.Web;

public class DynamicScriptManagerGenerationTests
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(30);

    private class CallbackScript(Func<string> getScript, Func<object>? getData = null) : DynamicScript, IGetScriptData
    {
        public override string GetScript() => getScript();
        public object GetScriptData() => (getData ?? getScript)();
    }

    private class CallbackScriptWithSuffix(Func<string> getScript, Func<string> getCacheSuffix)
        : CallbackScript(getScript), ICacheSuffix
    {
        public string CacheSuffix => getCacheSuffix();
    }

    private static DynamicScriptManager Create(ITwoLevelCache? cache = null)
    {
        return new DynamicScriptManager(cache ?? new TestTwoLevelCache(), new MockPermissions(), NullTextLocalizer.Instance);
    }

    /// <summary>
    /// Runs the action in threads that start together, and fails instead of waiting forever when they don't end.
    /// </summary>
    private static T[] RunParallel<T>(int count, Func<int, T> action)
    {
        var results = new T[count];
        var errors = new Exception?[count];
        using var barrier = new Barrier(count);
        var threads = Enumerable.Range(0, count).Select(i => new Thread(() =>
        {
            barrier.SignalAndWait();
            try
            {
                results[i] = action(i);
            }
            catch (Exception ex)
            {
                errors[i] = ex;
            }
        })
        { IsBackground = true }).ToArray();

        foreach (var thread in threads)
            thread.Start();

        var deadline = DateTime.UtcNow + Timeout;
        foreach (var thread in threads)
        {
            var remaining = deadline - DateTime.UtcNow;
            Assert.True(thread.Join(remaining > TimeSpan.Zero ? remaining : TimeSpan.Zero), "A thread has not ended.");
        }

        Assert.All(errors, Assert.Null);
        return results;
    }

    private static T RunWithTimeout<T>(Func<T> action) => RunParallel(1, _ => action())[0];

    [Theory]
    [InlineData(null)]
    [InlineData("Group")]
    public void Change_While_It_Is_Generated_Is_Not_Lost(string? groupKey)
    {
        var manager = Create();
        var value = "old";
        var changeOnce = true;
        manager.Register("Test", new CallbackScript(() =>
        {
            var result = value;
            if (changeOnce)
            {
                changeOnce = false;
                value = "new";
                manager.Changed("Test");
            }
            return result;
        })
        { GroupKey = groupKey });

        manager.GetScriptText("Test", json: false);

        Assert.Equal("new", manager.GetScriptText("Test", json: false));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("Group")]
    public void Registered_Hash_Of_A_Script_With_Data_Is_The_One_Of_Its_Json(string? groupKey)
    {
        var cache = new TestTwoLevelCache();
        var manager = Create(cache);
        var value = 1;
        manager.Register("Lookup.Test", new CallbackScript(() => "script" + value, () => new { value })
        {
            GroupKey = groupKey,
            Permission = "*"
        });

        string registeredHash() => manager.GetRegisteredScripts()["Lookup.Test"];
        string contentHash() => ((ScriptContent)manager.ReadScriptContent("Lookup.Test", json: true)!).Hash;

        // it is not known before the first request
        var unknown = registeredHash();
        var first = contentHash();
        Assert.NotEqual(first, unknown);
        Assert.Equal(first, registeredHash());
        Assert.Equal(first, registeredHash());

        value = 2;
        manager.Changed("Lookup.Test");
        Assert.NotEqual(first, registeredHash());
        var second = contentHash();
        Assert.NotEqual(first, second);
        Assert.Equal(second, registeredHash());

        if (groupKey != null)
        {
            value = 3;
            cache.ExpireGroupItems(groupKey);
            Assert.NotEqual(second, registeredHash());
            Assert.Equal(contentHash(), registeredHash());
        }
    }

    [Fact]
    public void Registered_Hash_Is_The_One_Of_The_Script_When_Only_That_Is_Used()
    {
        var manager = Create();
        manager.Register("Lookup.Test", new CallbackScript(() => "script", () => new { A = 1 }) { Permission = "*" });

        var hash = ((ScriptContent)manager.ReadScriptContent("Lookup.Test", json: false)!).Hash;

        Assert.Equal(hash, manager.GetRegisteredScripts()["Lookup.Test"]);
        Assert.Equal("Lookup.Test.js?v=" + hash, manager.GetScriptInclude("Lookup.Test"));
    }

    [Fact]
    public void Include_Has_The_Hash_Of_The_Script_And_Not_The_Json()
    {
        var manager = Create();
        manager.Register("Lookup.Test", new CallbackScript(() => "script", () => new { A = 1 }) { Permission = "*" });

        var jsonHash = ((ScriptContent)manager.ReadScriptContent("Lookup.Test", json: true)!).Hash;
        var scriptHash = ((ScriptContent)manager.ReadScriptContent("Lookup.Test", json: false)!).Hash;

        Assert.NotEqual(jsonHash, scriptHash);
        Assert.Equal("Lookup.Test.js?v=" + scriptHash, manager.GetScriptInclude("Lookup.Test"));
        Assert.Equal(jsonHash, manager.GetRegisteredScripts()["Lookup.Test"]);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("Group")]
    public void Requests_At_The_Same_Time_Generate_The_Content_Once(string? groupKey)
    {
        var manager = Create();
        var calls = 0;
        manager.Register("Test", new CallbackScript(() =>
        {
            Interlocked.Increment(ref calls);
            Thread.Sleep(200);
            return "content";
        })
        { GroupKey = groupKey });

        var results = RunParallel(8, _ => manager.GetScriptText("Test", json: false));

        Assert.All(results, x => Assert.Equal("content", x));
        Assert.Equal(1, calls);
    }

    [Fact]
    public void Content_That_Is_Not_Kept_Is_Not_Shared()
    {
        var manager = Create();
        var next = 0;
        manager.Register("Test", new CallbackScript(() =>
        {
            Thread.Sleep(50);
            return "content" + Interlocked.Increment(ref next);
        })
        { Expiration = TimeSpan.FromDays(-1) });

        var results = RunParallel(4, _ => manager.GetScriptText("Test", json: false));

        Assert.Equal(4, results.Distinct().Count());
    }

    [Fact]
    public void Error_Is_Given_To_The_Requests_That_Wait_And_Is_Not_Kept()
    {
        var manager = Create();
        var calls = 0;
        var fail = true;
        manager.Register("Test", new CallbackScript(() =>
        {
            Interlocked.Increment(ref calls);
            Thread.Sleep(200);
            return fail ? throw new InvalidOperationException("not now") : "content";
        }));

        var results = RunParallel(8, _ => Record.Exception(() => manager.GetScriptText("Test", json: false)));

        Assert.All(results, x => Assert.Equal("not now", Assert.IsType<InvalidOperationException>(x).Message));
        Assert.Equal(1, calls);

        fail = false;
        Assert.Equal("content", manager.GetScriptText("Test", json: false));
    }

    [Fact]
    public void Canceled_Request_Does_Not_Cancel_The_Ones_That_Wait_For_It()
    {
        var manager = Create();
        var calls = 0;
        manager.Register("Test", new CallbackScript(() =>
        {
            if (Interlocked.Increment(ref calls) > 1)
                return "content";

            Thread.Sleep(200);
            throw new OperationCanceledException();
        }));

        var results = RunParallel(4, _ =>
        {
            try
            {
                return manager.GetScriptText("Test", json: false);
            }
            catch (OperationCanceledException)
            {
                return "canceled";
            }
        });

        Assert.Single(results, "canceled");
        Assert.Equal(3, results.Count(x => x == "content"));
        Assert.Equal(2, calls);
    }

    [Fact]
    public void Canceled_Request_Does_Not_Cancel_The_Ones_That_Wait_For_It_While_It_Is_Ending()
    {
        var manager = Create();
        var calls = 0;
        manager.Register("Test", new CallbackScript(() =>
        {
            if (Interlocked.Increment(ref calls) > 1)
                return "content";

            Thread.Sleep(200);
            throw new OperationCanceledException();
        }));

        using var others = new CountdownEvent(3);
        var othersEndedFirst = false;
        bool waitForOthers()
        {
            othersEndedFirst = others.Wait(TimeSpan.FromSeconds(5));
            return true;
        }

        var results = RunParallel(4, _ =>
        {
            try
            {
                var content = manager.GetScriptText("Test", json: false);
                others.Signal();
                return content;
            }
            // a filter runs before the finally blocks of the manager, which remove the generation
            catch (OperationCanceledException) when (waitForOthers())
            {
                return "canceled";
            }
        });

        Assert.Single(results, "canceled");
        Assert.Equal(3, results.Count(x => x == "content"));
        Assert.Equal(2, calls);
        Assert.True(othersEndedFirst);
    }

    /// <summary>What a source that doesn't answer in time ends with, e.g. an HttpClient.</summary>
    private sealed class SourceTimeoutException : TaskCanceledException
    {
    }

    [Fact]
    public void Requests_Wait_For_At_Most_Two_Generations_When_The_Source_Of_The_Script_Times_Out()
    {
        var manager = Create();
        manager.Register("Test", new CallbackScript(() =>
        {
            Thread.Sleep(200);
            throw new SourceTimeoutException();
        }));

        // each generation has an exception of its own, which is thrown again in the requests that wait for it
        using var generations = new ThreadLocal<HashSet<Exception>>(() => [], trackAllValues: true);
        void onThrow(object? sender, FirstChanceExceptionEventArgs e)
        {
            if (e.Exception is SourceTimeoutException)
                generations.Value!.Add(e.Exception);
        }

        AppDomain.CurrentDomain.FirstChanceException += onThrow;
        try
        {
            var results = RunParallel(20, _ => Record.Exception(() => manager.GetScriptText("Test", json: false)));
            Assert.All(results, x => Assert.IsType<SourceTimeoutException>(x));
        }
        finally
        {
            AppDomain.CurrentDomain.FirstChanceException -= onThrow;
        }

        Assert.Equal(20, generations.Values.Count);
        Assert.Equal(2, generations.Values.Max(x => x.Count));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("Group")]
    public void Request_After_A_Change_Does_Not_Get_The_Content_That_Was_Started_Before(string? groupKey)
    {
        var cache = new TestTwoLevelCache();
        var manager = Create(cache);
        var value = "old";
        using var started = new ManualResetEventSlim();
        using var proceed = new ManualResetEventSlim();
        manager.Register("Test", new CallbackScript(() =>
        {
            var result = value;
            if (result == "old")
            {
                started.Set();
                proceed.Wait(Timeout);
            }
            return result;
        })
        { GroupKey = groupKey });

        var results = RunParallel(2, i =>
        {
            if (i == 0)
                return manager.GetScriptText("Test", json: false);

            started.Wait(Timeout);
            value = "new";
            if (groupKey != null)
                cache.ExpireGroupItems(groupKey);
            else
                manager.Changed("Test");

            // a request for an expired group has to wait for the other one to know that
            var release = new Timer(_ => proceed.Set(), null, 100, System.Threading.Timeout.Infinite);
            try
            {
                return manager.GetScriptText("Test", json: false);
            }
            finally
            {
                proceed.Set();
                release.Dispose();
            }
        });

        Assert.Equal("new", results[1]);
        Assert.Equal("new", manager.GetScriptText("Test", json: false));
    }

    [Fact]
    public void Script_Can_Ask_For_Other_Scripts_And_For_Itself()
    {
        var manager = Create();
        var depth = 0;
        manager.Register("Part", new CallbackScript(() => "part"));
        manager.Register("Outer", new CallbackScript(() => "(" + manager.GetScriptText("Part", json: false) + ")"));
        manager.Register("Self", new CallbackScript(() => ++depth < 3 ? "[" + manager.GetScriptText("Self", json: false) + "]" : "end"));

        Assert.Equal("(part)", RunWithTimeout(() => manager.GetScriptText("Outer", json: false)));
        Assert.Equal("[[end]]", RunWithTimeout(() => manager.GetScriptText("Self", json: false)));
        Assert.Equal("[[end]]", manager.GetScriptText("Self", json: false));
    }

    [Fact]
    public void Script_Can_Ask_For_Itself_In_Another_Thread()
    {
        var manager = Create();
        var depth = 0;
        manager.Register("Self", new CallbackScript(() => Interlocked.Increment(ref depth) == 1 ?
            "[" + Task.Run(() => manager.GetScriptText("Self", json: false)).GetAwaiter().GetResult() + "]" : "end"));

        Assert.Equal("[end]", RunWithTimeout(() => manager.GetScriptText("Self", json: false)));
    }

    [Fact]
    public void Scripts_That_Ask_For_Each_Other_At_The_Same_Time_Do_Not_Wait_Forever()
    {
        var manager = Create();
        using var bothStarted = new Barrier(2);
        var starts = 0;

        CallbackScript create(string other) => new(() =>
        {
            // the first call of each one waits until the other one has started too
            if (Interlocked.Increment(ref starts) > 2)
                return "end";

            bothStarted.SignalAndWait(Timeout);
            return "[" + manager.GetScriptText(other, json: false) + "]";
        });

        manager.Register("A", create("B"));
        manager.Register("B", create("A"));

        var results = RunParallel(2, i => manager.GetScriptText(i == 0 ? "A" : "B", json: false));

        Assert.All(results, x => Assert.Contains("end", x));
    }

    [Fact]
    public void Script_That_Always_Asks_For_Itself_Gets_An_Exception()
    {
        var manager = Create();
        manager.Register("Self", new CallbackScript(() => manager.GetScriptText("Self", json: false) + "x"));

        Assert.Throws<InsufficientExecutionStackException>(() => manager.GetScriptText("Self", json: false));
    }

    [Theory]
    [InlineData(null, 0)]
    [InlineData(null, 600)]
    [InlineData("Group", 0)]
    [InlineData("Group", 600)]
    public void Content_For_A_Cache_Suffix_Expires_When_It_Is_Not_Used(string? groupKey, int expiration)
    {
        var clock = new TestClock();
        var cache = new ClockTwoLevelCache(clock);
        var manager = Create(cache);
        var calls = 0;
        var suffix = "user1";
        manager.Register("Test", new CallbackScriptWithSuffix(() => "content" + ++calls, () => suffix)
        {
            GroupKey = groupKey,
            Expiration = TimeSpan.FromSeconds(expiration)
        });

        Assert.Equal("content1", manager.GetScriptText("Test", json: false));

        if (expiration == 0)
        {
            // asking for the address of the script is also a use
            for (var i = 0; i < 5; i++)
            {
                clock.UtcNow += TimeSpan.FromMinutes(40);
                manager.GetScriptInclude("Test");
            }

            Assert.Equal("content1", manager.GetScriptText("Test", json: false));
        }

        clock.UtcNow += TimeSpan.FromMinutes(61);
        Assert.Equal("content2", manager.GetScriptText("Test", json: false));

        // the content without a suffix is the same for all users
        suffix = "";
        Assert.Equal("content3", manager.GetScriptText("Test", json: false));
        clock.UtcNow += expiration == 0 ? TimeSpan.FromDays(3) : TimeSpan.FromMinutes(9);
        Assert.Equal("content3", manager.GetScriptText("Test", json: false));
    }

#pragma warning disable CS0618 // the clock of the memory cache is only marked obsolete to hide it
    private class TestClock : Microsoft.Extensions.Internal.ISystemClock
    {
        public DateTimeOffset UtcNow { get; set; } = DateTimeOffset.UtcNow;
    }

    private class ClockTwoLevelCache(TestClock clock) : ITwoLevelCache
    {
        public IMemoryCache Memory { get; } = new MemoryCache(new MemoryCacheOptions { Clock = clock });
        public IDistributedCache Distributed { get; } = new MemoryDistributedCache(Options.Create(new MemoryDistributedCacheOptions()));
    }
#pragma warning restore CS0618

    [Fact]
    public void Script_That_Is_Registered_Again_While_It_Is_Generated_Is_Not_Lost()
    {
        var manager = Create();
        var registered = false;
        manager.Register("Test", new CallbackScript(() =>
        {
            if (!registered)
            {
                registered = true;
                manager.Register("Test", new CallbackScript(() => "new"));
                manager.Changed("Test");
            }
            return "old";
        }));

        manager.GetScriptText("Test", json: false);

        Assert.Equal("new", manager.GetScriptText("Test", json: false));
    }

    [Fact]
    public void Generation_Of_A_Variant_Expires_Together_With_Its_Content()
    {
        var clock = new TestClock();
        var cache = new ClockTwoLevelCache(clock);
        var manager = Create(cache);
        manager.Register("Test", new CallbackScriptWithSuffix(() => "content", () => "v1") { GroupKey = "Group" });
        manager.GetScriptText("Test", json: false);

        int count() => ((MemoryCache)cache.Memory).Keys.OfType<string>().Count(x => x.Contains("v1") && cache.Memory.TryGetValue(x, out _));
        Assert.Equal(2, count());

        clock.UtcNow += TimeSpan.FromHours(2);
        Assert.Equal(0, count());
        Assert.Equal("content", manager.GetScriptText("Test", json: false));
    }

    [Fact]
    public void Content_That_Could_Not_Be_Minified_Is_Temporary()
    {
        var available = false;
        var time = new FakeTime();
        var minifier = new EsBuild.EsBuildMinifier(cliFactory: () => available ? new FakeCLI() :
            throw new TimeoutException("no network"), timeProvider: time);
        var clock = new TestClock();
        var manager = Create(new ClockTwoLevelCache(clock));
        manager.Register("Part", new CallbackScript(() => minifier.MinifyScript("part", new()).Code) { Permission = "*" });
        manager.Register("Bundle", new CallbackScript(() => "bundle:" + manager.GetScriptText("Part", json: false)) { Permission = "*" });
        manager.Register("Other", new CallbackScript(() => "other") { Permission = "*" });

        ScriptContent read(string name) => (ScriptContent)manager.ReadScriptContent(name, json: false)!;

        Assert.True(read("Bundle").IsTemporary);
        Assert.True(read("Part").IsTemporary);
        Assert.False(read("Other").IsTemporary);

        available = true;
        time.Elapsed += EsBuild.EsBuildCLISource.RetryAfter;
        Assert.Equal("bundle:part", manager.GetScriptText("Bundle", json: false));

        clock.UtcNow += EsBuild.EsBuildCLISource.RetryAfter;
        Assert.Equal("bundle:JS", manager.GetScriptText("Bundle", json: false));
        Assert.False(read("Bundle").IsTemporary);
    }

    private sealed class FakeTime : TimeProvider
    {
        public TimeSpan Elapsed { get; set; }
        public override long TimestampFrequency => TimeSpan.TicksPerSecond;
        public override long GetTimestamp() => Elapsed.Ticks;
    }

    private sealed class FakeCLI : EsBuild.IEsBuildCLI
    {
        public string MinifyCss(string code, int lineLimit = 1000) => "CSS";
        public string MinifyScript(string code, int lineLimit = 1000) => "JS";
    }
}
