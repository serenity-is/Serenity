using Microsoft.AspNetCore.Mvc.Controllers;

namespace Serenity.Services;

public class ServiceEndpointMoreTests
{
#pragma warning disable CA1822 // Mark members as static
#pragma warning disable IDE0060 // Remove unused parameter
    [ConnectionKey("Test")]
    private class TestEndpoint : ServiceEndpoint
    {
        public void UowAction(IUnitOfWork uow)
        {
        }

        public void ConnAction(IDbConnection connection)
        {
        }

        public IRequestContext ContextPublic => Context;
        public bool HasContextPublic => HasRequestContext;
        public ITwoLevelCache CachePublic => Cache;
        public ITextLocalizer LocalizerPublic => Localizer;
        public IPermissionService PermissionsPublic => Permissions;
        public void SetContext(IRequestContext context) => Context = context;
        public bool IsDisposed { get; private set; }

        protected override void Dispose(bool disposing)
        {
            IsDisposed |= disposing;
            base.Dispose(disposing);
        }

        public void ExecutedSync(ActionExecutedContext context) => OnActionExecuted(context);
    }

    private class NoKeyEndpoint : ServiceEndpoint
    {
        public void UowAction(IUnitOfWork uow)
        {
        }
    }

    [ConnectionKey("Test")]
    [TransactionSettings(IsolationLevel.ReadCommitted, DeferStart = true)]
    private class SettingsEndpoint : ServiceEndpoint
    {
        public void UowAction(IUnitOfWork uow)
        {
        }
    }

    [ConnectionKey("Test")]
    [TransactionSettings(DeferStart = false)]
    private class NoLevelEndpoint : ServiceEndpoint
    {
        public void UowAction(IUnitOfWork uow)
        {
        }
    }

    private class LevelConnection : MockDbConnection
    {
        public IsolationLevel? Level { get; private set; }
        public bool FailCommit { get; set; }

        protected override System.Data.Common.DbTransaction BeginDbTransaction(IsolationLevel isolationLevel)
        {
            Level = isolationLevel;
            return FailCommit ? new FailingTransaction(this) : base.BeginDbTransaction(isolationLevel);
        }
    }

    private class FailingTransaction(LevelConnection connection) : System.Data.Common.DbTransaction
    {
        public override IsolationLevel IsolationLevel => IsolationLevel.ReadCommitted;
        protected override System.Data.Common.DbConnection DbConnection => connection;
        public override void Commit() => throw new InvalidOperationException("This transaction has completed.");
        public override void Rollback() { }
    }

    private class NonActionResult : IActionResult
    {
        public Task ExecuteResultAsync(ActionContext context) => Task.CompletedTask;
    }
#pragma warning restore IDE0060 // Remove unused parameter
#pragma warning restore CA1822 // Mark members as static

    private static TestEndpoint CreateEndpoint(bool withRequestContext = true, IDbConnection? connection = null)
    {
        var services = new ServiceCollection();
        services.AddSingleton<ISqlConnections>(new MockSqlConnections { OnNewByKey = _ => connection ?? new MockDbConnection() });
        if (withRequestContext)
            services.AddSingleton<IRequestContext>(new NullRequestContext());

        return new TestEndpoint
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { RequestServices = services.BuildServiceProvider() }
            }
        };
    }

    private static ActionExecutingContext CreateExecutingContext(ServiceEndpoint endpoint, string methodName)
    {
        var method = endpoint.GetType().GetMethod(methodName)!;
        var actionDescriptor = new ControllerActionDescriptor
        {
            MethodInfo = method,
            Parameters =
            [
                new ParameterDescriptor
                {
                    Name = method.GetParameters()[0].Name,
                    ParameterType = method.GetParameters()[0].ParameterType
                }
            ]
        };
        var actionContext = new ActionContext(endpoint.HttpContext, new RouteData(), actionDescriptor);
        return new ActionExecutingContext(actionContext, [], new Dictionary<string, object?>(), endpoint);
    }

    [Fact]
    public void OnActionExecuting_With_UnitOfWork_Parameter_Creates_UnitOfWork()
    {
        var endpoint = CreateEndpoint();
        var context = CreateExecutingContext(endpoint, nameof(TestEndpoint.UowAction));

        endpoint.OnActionExecuting(context);

        Assert.IsType<UnitOfWork>(context.ActionArguments["uow"]);
    }

    [Fact]
    public void OnActionExecuting_With_Connection_Parameter_Sets_Argument()
    {
        var endpoint = CreateEndpoint();
        var context = CreateExecutingContext(endpoint, nameof(TestEndpoint.ConnAction));

        endpoint.OnActionExecuting(context);

        Assert.NotNull(context.ActionArguments["connection"]);
    }

    [Fact]
    public void OnActionExecuting_Throws_Without_ConnectionKey()
    {
        var endpoint = new NoKeyEndpoint
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    RequestServices = new ServiceCollection()
                        .AddSingleton<ISqlConnections>(new MockSqlConnections { OnNewByKey = _ => new MockDbConnection() })
                        .BuildServiceProvider()
                }
            }
        };
        var context = CreateExecutingContext(endpoint, nameof(NoKeyEndpoint.UowAction));

        Assert.Throws<ArgumentNullException>(() => endpoint.OnActionExecuting(context));
    }

    [Fact]
    public void OnActionExecuting_Uses_TransactionSettings_Attribute()
    {
        var services = new ServiceCollection()
            .AddSingleton<ISqlConnections>(new MockSqlConnections { OnNewByKey = _ => new MockDbConnection() })
            .BuildServiceProvider();
        var endpoint = new SettingsEndpoint
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { RequestServices = services }
            }
        };
        var context = CreateExecutingContext(endpoint, nameof(SettingsEndpoint.UowAction));

        endpoint.OnActionExecuting(context);

        Assert.IsType<UnitOfWork>(context.ActionArguments["uow"]);
    }

    [Fact]
    public void OnActionExecuting_Uses_The_IsolationLevel_Of_The_Options_When_The_Attribute_Has_None()
    {
        using var connection = new LevelConnection();
        var services = new ServiceCollection()
            .AddSingleton<ISqlConnections>(new MockSqlConnections { OnNewByKey = _ => connection })
            .Configure<TransactionSettings>(x => x.IsolationLevel = IsolationLevel.Serializable)
            .BuildServiceProvider();
        var endpoint = new NoLevelEndpoint
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { RequestServices = services }
            }
        };

        endpoint.OnActionExecuting(CreateExecutingContext(endpoint, nameof(NoLevelEndpoint.UowAction)));

        Assert.Equal(IsolationLevel.Serializable, connection.Level);
    }

    [Fact]
    public void OnActionExecuted_Commits_And_Wraps_Result()
    {
        var endpoint = CreateEndpoint();
        var executing = CreateExecutingContext(endpoint, nameof(TestEndpoint.UowAction));
        endpoint.OnActionExecuting(executing);
        int commits = 0;
        ((UnitOfWork)executing.ActionArguments["uow"]!).OnCommit += () => commits++;

        var executedContext = new ActionExecutedContext(
            executing, [], endpoint) { Result = new NonActionResult() };
        endpoint.ExecutedSync(executedContext);

        Assert.Equal(1, commits);
        Assert.IsType<Result<object?>>(executedContext.Result);
    }

    [Fact]
    public void OnActionExecuted_Disposes_On_Exception()
    {
        var endpoint = CreateEndpoint();
        var executing = CreateExecutingContext(endpoint, nameof(TestEndpoint.UowAction));
        endpoint.OnActionExecuting(executing);
        int rollbacks = 0;
        ((UnitOfWork)executing.ActionArguments["uow"]!).OnRollback += () => rollbacks++;

        var executedContext = new ActionExecutedContext(
            executing, [], endpoint) { Exception = new ValidationError("err") };
        endpoint.ExecutedSync(executedContext);

        Assert.Equal(1, rollbacks);
    }

    private static async Task Execute(ServiceEndpoint endpoint, ActionExecutingContext context, Action<UnitOfWork> action)
    {
        await endpoint.OnActionExecutionAsync(context, () =>
        {
            action((UnitOfWork)context.ActionArguments["uow"]!);
            return Task.FromResult(new ActionExecutedContext(context, [], endpoint));
        });
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task An_Error_Of_The_Commit_Is_Not_Hidden(bool async)
    {
        var connection = new LevelConnection { FailCommit = true };
        var endpoint = CreateEndpoint(connection: connection);
        var context = CreateExecutingContext(endpoint, nameof(TestEndpoint.UowAction));
        int commits = 0, rollbacks = 0;
        void action(UnitOfWork uow)
        {
            uow.OnCommit += () => commits++;
            uow.OnRollback += () => rollbacks++;
        }

        if (async)
            await Assert.ThrowsAsync<InvalidOperationException>(() => Execute(endpoint, context, action));
        else
        {
            endpoint.OnActionExecuting(context);
            action((UnitOfWork)context.ActionArguments["uow"]!);
            Assert.Throws<InvalidOperationException>(() => endpoint.ExecutedSync(new ActionExecutedContext(context, [], endpoint)));
        }

        Assert.Equal(0, commits);
        Assert.Equal(1, rollbacks);
        Assert.Equal(ConnectionState.Closed, connection.State);
    }

    [Fact]
    public async Task An_Action_May_Commit_Or_Dispose_The_UnitOfWork_Itself()
    {
        var endpoint = CreateEndpoint();

        await Execute(endpoint, CreateExecutingContext(endpoint, nameof(TestEndpoint.UowAction)), uow =>
        {
            Assert.False(uow.IsCompleted);
            uow.Commit();
            Assert.True(uow.IsCompleted);
        });

        await Execute(endpoint, CreateExecutingContext(endpoint, nameof(TestEndpoint.UowAction)), uow =>
        {
            uow.Dispose();
            Assert.True(uow.IsCompleted);
        });
    }

    [Fact]
    public async Task DisposeAsync_Also_Calls_The_Sync_One()
    {
        var endpoint = CreateEndpoint();

        await ((IAsyncDisposable)endpoint).DisposeAsync();

        Assert.True(endpoint.IsDisposed);
    }

    [Fact]
    public void Context_Properties_Return_Request_Context_Services()
    {
        var endpoint = CreateEndpoint();
        var requestContext = endpoint.ContextPublic;

        Assert.NotNull(requestContext);
        Assert.Same(requestContext.Cache, endpoint.CachePublic);
        Assert.Same(requestContext.Localizer, endpoint.LocalizerPublic);
        Assert.Same(requestContext.Permissions, endpoint.PermissionsPublic);
        Assert.True(endpoint.HasContextPublic);
    }

    [Fact]
    public void Context_Throws_When_Request_Context_Not_Registered()
    {
        var endpoint = CreateEndpoint(withRequestContext: false);
        Assert.Throws<InvalidOperationException>(() => endpoint.ContextPublic);
    }

    [Fact]
    public void Context_Setter_Throws_For_Null()
    {
        var endpoint = CreateEndpoint();
        Assert.Throws<ArgumentNullException>(() => endpoint.SetContext(null!));
    }

    [Fact]
    public void Dispose_Releases_Resources()
    {
        var endpoint = CreateEndpoint();
        var context = CreateExecutingContext(endpoint, nameof(TestEndpoint.UowAction));
        endpoint.OnActionExecuting(context);

        endpoint.Dispose();
        endpoint.Dispose();
    }
}
