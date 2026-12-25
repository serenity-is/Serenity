using System.Collections;

namespace Serenity.Web;

public class LookupScriptRegistrationTests
{
    [LookupScript("Registration.LookupRow")]
    private class RegLookupRow : Row<RegLookupRow.RowFields>, IIdRow, INameRow
    {
        [IdProperty, Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [NameProperty]
        public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public StringField Name = null!;
        }
    }

    [LookupScript("Registration.LeftOut"), ReadPermission("Items")]
    private class RegLeftOutRow : Row<RegLeftOutRow.RowFields>, IIdRow
    {
        [IdProperty, Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        [LookupInclude, ReadPermission("Prices")]
        public decimal? Price { get => fields.Price[this]; set => fields.Price[this] = value; }

        [LookupInclude(IgnoreReadPermission = true), ReadPermission("Prices")]
        public decimal? Listed { get => fields.Listed[this]; set => fields.Listed[this] = value; }

        [LookupInclude]
        public string? Code { get => fields.Code[this]; set => fields.Code[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
            public DecimalField Price = null!;
            public DecimalField Listed = null!;
            public StringField Code = null!;
        }
    }

    private sealed class LogCollector : Microsoft.Extensions.Logging.ILoggerFactory, Microsoft.Extensions.Logging.ILogger
    {
        public List<string> Messages { get; } = [];
        public void AddProvider(Microsoft.Extensions.Logging.ILoggerProvider provider) { }
        public Microsoft.Extensions.Logging.ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(Microsoft.Extensions.Logging.LogLevel logLevel) => true;
        public void Log<TState>(Microsoft.Extensions.Logging.LogLevel logLevel, Microsoft.Extensions.Logging.EventId eventId, TState state,
            Exception? exception, Func<TState, Exception?, string> formatter) => Messages.Add(formatter(state, exception));
        public void Dispose() { }
    }

    [LookupScript("Registration.Custom")]
    private class RegCustomLookup : LookupScript
    {
        protected override IEnumerable GetItems() => Array.Empty<object>();
    }

    [LookupScript("Registration.Bad")]
    private class RegBadLookup
    {
    }

    [LookupScript("Registration.Same")]
    private class DuplicateA : LookupScript
    {
        protected override IEnumerable GetItems() => Array.Empty<object>();
    }

    [LookupScript("Registration.Same")]
    private class DuplicateB : LookupScript
    {
        protected override IEnumerable GetItems() => Array.Empty<object>();
    }

    [LookupScript]
    private class RegAutoLookup : LookupScript
    {
        protected override IEnumerable GetItems() => Array.Empty<object>();
    }

    [LookupScript("Registration.External")]
    private class RegExternalLookup : LookupScript
    {
        protected override IEnumerable GetItems() => Array.Empty<object>();
    }

    [LookupScript(typeof(RegExternalLookup))]
    private class RegExternalRow : Row<RegExternalRow.RowFields>, IIdRow
    {
        [IdProperty, Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
        }
    }

    [LookupScript("Registration.Generic")]
    private class RegGenericLookup<T> : LookupScript
        where T : class, IRow, new()
    {
        protected override IEnumerable GetItems() => Array.Empty<object>();
    }

    [LookupScript(typeof(RegGenericLookup<>))]
    private class RegGenericRow : Row<RegGenericRow.RowFields>, IIdRow
    {
        [IdProperty, Identity]
        public int? Id { get => fields.Id[this]; set => fields.Id[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field Id = null!;
        }
    }

    [LookupScript("Registration.Perm", Permission = "P", Expiration = 60)]
    private class RegPermLookup : LookupScript
    {
        protected override IEnumerable GetItems() => Array.Empty<object>();
    }

    private static ServiceProvider CreateServices(LogCollector? log = null)
    {
        return new ServiceCollection()
            .AddSingleton<Microsoft.Extensions.Logging.ILoggerFactory>(log ?? new())
            .AddSingleton<ISqlConnections>(new MockSqlConnections
            {
                OnNewByKey = _ => new MockDbConnection()
                    .InterceptExecuteReader(_ => new MockDbDataReader())
            })
            .BuildServiceProvider();
    }

    [Fact]
    public void RegisterLookupScripts_Throws_For_Null_Arguments()
    {
        var manager = new MockDynamicScriptManager();
        var typeSource = new MockTypeSource();
        var services = CreateServices();

        Assert.Throws<ArgumentNullException>(() =>
            LookupScriptRegistration.RegisterLookupScripts(null!, typeSource, services));
        Assert.Throws<ArgumentNullException>(() =>
            LookupScriptRegistration.RegisterLookupScripts(manager, null!, services));
        Assert.Throws<ArgumentNullException>(() =>
            LookupScriptRegistration.RegisterLookupScripts(manager, typeSource, null!));
    }

    [Fact]
    public void RegisterLookupScripts_Registers_Row_And_Custom_Lookups()
    {
        var manager = new MockDynamicScriptManager();

        LookupScriptRegistration.RegisterLookupScripts(manager,
            new MockTypeSource(typeof(RegLookupRow), typeof(RegCustomLookup)), CreateServices());

        Assert.True(manager.IsRegistered("Lookup.Registration.LookupRow"));
        Assert.True(manager.IsRegistered("Lookup.Registration.Custom"));
    }

    [Fact]
    public void RegisterLookupScripts_Logs_The_Fields_That_Are_Left_Out()
    {
        var log = new LogCollector();

        LookupScriptRegistration.RegisterLookupScripts(new MockDynamicScriptManager(),
            new MockTypeSource(typeof(RegLookupRow), typeof(RegLeftOutRow)), CreateServices(log));

        Assert.Contains("Registration.LeftOut leaves out Price,", Assert.Single(log.Messages));
    }

    [Fact]
    public void RegisterLookupScripts_Uses_Auto_Lookup_Key()
    {
        var manager = new MockDynamicScriptManager();

        LookupScriptRegistration.RegisterLookupScripts(manager,
            new MockTypeSource(typeof(RegAutoLookup)), CreateServices());

        var key = LookupScriptAttribute.AutoLookupKeyFor(typeof(RegAutoLookup));
        Assert.True(manager.IsRegistered("Lookup." + key));
    }

    [Fact]
    public void RegisterLookupScripts_Throws_For_Non_Lookup_Type()
    {
        var manager = new MockDynamicScriptManager();

        Assert.Throws<InvalidOperationException>(() =>
            LookupScriptRegistration.RegisterLookupScripts(manager,
                new MockTypeSource(typeof(RegBadLookup)), CreateServices()));
    }

    [Fact]
    public void RegisterLookupScripts_Throws_For_Duplicate_Keys()
    {
        var manager = new MockDynamicScriptManager();

        Assert.Throws<InvalidOperationException>(() =>
            LookupScriptRegistration.RegisterLookupScripts(manager,
                new MockTypeSource(typeof(DuplicateA), typeof(DuplicateB)), CreateServices()));
    }

    [Fact]
    public void RegisterLookupScripts_Skips_Row_With_External_Lookup_Type()
    {
        var manager = new MockDynamicScriptManager();

        LookupScriptRegistration.RegisterLookupScripts(manager,
            new MockTypeSource(typeof(RegExternalRow), typeof(RegExternalLookup)), CreateServices());

        Assert.True(manager.IsRegistered("Lookup.Registration.External"));
    }

    [Fact]
    public void RegisterLookupScripts_Creates_Generic_Lookup_Type()
    {
        var manager = new MockDynamicScriptManager();

        LookupScriptRegistration.RegisterLookupScripts(manager,
            new MockTypeSource(typeof(RegGenericRow)), CreateServices());

        Assert.True(manager.IsRegistered("Lookup.Registration.Generic"));
    }

    [Fact]
    public void RegisterLookupScripts_Applies_Permission_And_Expiration()
    {
        var manager = new MockDynamicScriptManager();

        LookupScriptRegistration.RegisterLookupScripts(manager,
            new MockTypeSource(typeof(RegPermLookup)), CreateServices());

        var script = (DynamicScript)manager.Registered["Lookup.Registration.Perm"];
        Assert.Equal("P", script.Permission);
        Assert.Equal(TimeSpan.FromSeconds(60), script.Expiration);
    }
}
