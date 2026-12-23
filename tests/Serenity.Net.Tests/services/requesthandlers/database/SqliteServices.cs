using System.Data;
using System.Globalization;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Serenity.Extensions.DependencyInjection;

namespace Serenity.Services;

/// <summary>
/// Runs the default request handlers with their real behaviors on an in-memory SQLite database,
/// either the sync or the async ones.
/// </summary>
internal sealed class SqliteServices : IDisposable
{
    private readonly bool useAsync;
    private readonly ServiceProvider services;
    private readonly SqliteConnection connection;

    public SqliteServices(bool useAsync, params Type[] types)
    {
        this.useAsync = useAsync;

        var collection = new ServiceCollection();
        collection.AddSingleton<ITypeSource>(new MockTypeSource([.. typeof(SaveRequestHandler<>).Assembly.GetTypes(), .. types]));
        collection.AddSingleton<IPermissionService>(new MockPermissions(x => x == SpecialPermissionKeys.Public || Permissions.Contains(x)));
        collection.AddSingleton<IUserAccessor>(new MockUserAccessor(() => "tester", () => UserId));
        collection.AddMemoryCache();
        collection.AddDistributedMemoryCache();
        collection.AddLogging();
        collection.AddServiceHandlers();
        services = collection.BuildServiceProvider();

        connection = new SqliteConnection("Data Source=:memory:");
        connection.Open();
        Connection = new WrappedConnection(connection, SqliteDialect.Instance, new CommandLogger(Commands));

        foreach (var type in types.Where(typeof(IRow).IsAssignableFrom))
        {
            var row = (IRow)Activator.CreateInstance(type)!;
            Execute($"CREATE TABLE {row.Table} ({string.Join(", ", row.GetTableFields().Select(x => x.Name + " " + SqliteType(x) +
                (ReferenceEquals(x, row.IdField) ? " PRIMARY KEY" : "")))})");
        }

        Commands.Clear();
    }

    public HashSet<string> Permissions { get; } = [];

    public string UserId { get; set; } = "1";

    /// <summary>The SQL of the commands that are run</summary>
    public List<string> Commands { get; } = [];

    public IDbConnection Connection { get; }

    private static string SqliteType(Field field) => field switch
    {
        StringField or GuidField => "TEXT",
        DateTimeField => "DATETIME",
        _ => "INTEGER"
    };

    public void Dispose()
    {
        connection.Dispose();
        services.Dispose();
    }

    public void Execute(string sql)
    {
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        command.ExecuteNonQuery();
    }

    /// <summary>Gets the records as a text like "1:a 2:b"</summary>
    public string Query(string sql)
    {
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        using var reader = command.ExecuteReader();
        var records = new List<string>();
        while (reader.Read())
            records.Add(string.Join(":", Enumerable.Range(0, reader.FieldCount).Select(i => reader.IsDBNull(i) ? "null" :
                Convert.ToString(reader.GetValue(i), CultureInfo.InvariantCulture))));
        return string.Join(" ", records);
    }

    private THandler Handler<THandler>(Type rowType) where THandler : class =>
        services.GetRequiredService<IDefaultHandlerFactory>().CreateHandler<THandler>(rowType);

    private async Task<TResult> InUnitOfWork<TResult>(Func<IUnitOfWork, Task<TResult>> action)
    {
        using var uow = new UnitOfWork(Connection);
        var result = await action(uow);
        uow.Commit();
        return result;
    }

    public async Task<ListResponse<TRow>> List<TRow>(ListRequest? request = null) where TRow : class, IRow, new()
    {
        request ??= new();
        return (ListResponse<TRow>)(useAsync ?
            await Handler<IListRequestProcessorAsync>(typeof(TRow)).ProcessAsync(Connection, request) :
            Handler<IListRequestProcessor>(typeof(TRow)).Process(Connection, request));
    }

    public async Task<RetrieveResponse<TRow>> Retrieve<TRow>(object id, params string[] includeColumns) where TRow : class, IRow, new()
    {
        var request = new RetrieveRequest { EntityId = id, IncludeColumns = [.. includeColumns] };
        return (RetrieveResponse<TRow>)(useAsync ?
            await Handler<IRetrieveRequestProcessorAsync>(typeof(TRow)).ProcessAsync(Connection, request) :
            Handler<IRetrieveRequestProcessor>(typeof(TRow)).Process(Connection, request));
    }

    private Task<object> Save<TRow>(SaveRequest<TRow> request, SaveRequestType type) where TRow : class, IRow, new()
    {
        return InUnitOfWork(async uow => (useAsync ?
            await Handler<ISaveRequestProcessorAsync>(typeof(TRow)).ProcessAsync(uow, request, type) :
            Handler<ISaveRequestProcessor>(typeof(TRow)).Process(uow, request, type)).EntityId!);
    }

    public Task<object> Create<TRow>(TRow entity, Dictionary<string, TRow>? localizations = null) where TRow : class, IRow, new()
    {
        return Save(new SaveRequest<TRow> { Entity = entity, Localizations = localizations }, SaveRequestType.Create);
    }

    public Task Update<TRow>(object id, TRow entity, Dictionary<string, TRow>? localizations = null) where TRow : class, IRow, new()
    {
        return Save(new SaveRequest<TRow> { EntityId = id, Entity = entity, Localizations = localizations }, SaveRequestType.Update);
    }

    public Task Delete<TRow>(object id) where TRow : class, IRow, new()
    {
        var request = new DeleteRequest { EntityId = id };
        return InUnitOfWork(async uow => useAsync ?
            await Handler<IDeleteRequestProcessorAsync>(typeof(TRow)).ProcessAsync(uow, request) :
            Handler<IDeleteRequestProcessor>(typeof(TRow)).Process(uow, request));
    }

    public Task Undelete<TRow>(object id) where TRow : class, IRow, new()
    {
        var request = new UndeleteRequest { EntityId = id };
        return InUnitOfWork(async uow => useAsync ?
            await Handler<IUndeleteRequestProcessorAsync>(typeof(TRow)).ProcessAsync(uow, request) :
            Handler<IUndeleteRequestProcessor>(typeof(TRow)).Process(uow, request));
    }

    private sealed class CommandLogger(List<string> commands) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            var text = formatter(state, exception);
            if (!text.Contains("END"))
                commands.Add(text);
        }
    }
}
