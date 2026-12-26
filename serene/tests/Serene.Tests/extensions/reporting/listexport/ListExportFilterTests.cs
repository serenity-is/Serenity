using System.Collections;
using System.Reflection;
using System.Text;
using Microsoft.AspNetCore.Mvc.Controllers;
using Serenity.PropertyGrid;
using Serenity.Web;

namespace Serenity.Reporting;

public class ListExportFilterTests
{
    public class TestItem
    {
        public string? Name { get; set; }
        public decimal? Amount { get; set; }
        public DateTime? Date { get; set; }
    }

    [ColumnsScript("Test.Items")]
    public class TestItemColumns
    {
        [System.ComponentModel.DisplayName("Item name")]
        public string? Name { get; set; }
        public decimal? Amount { get; set; }
        public DateTime? Date { get; set; }
    }

    [ColumnsScript("Test.Secret", Permission = "Secret:Read")]
    public class SecretColumns
    {
        public string? Name { get; set; }
    }

    [ColumnsScript("Test.Partial")]
    public class PartialColumns
    {
        public string? Name { get; set; }
        [ReadPermission("Amount:Read")]
        public decimal? Amount { get; set; }
    }

    [BasedOnRow(typeof(Serenity.Extensions.EntityLinkTestOrderRow), CheckNames = false)]
    public class OrderColumns
    {
    }

    public class TestEndpoint
    {
        public void List() { }

        public ListResponse<Serenity.Extensions.EntityLinkTestOrderRow> Orders() => new();

        public Task<ListResponse<ListExportTestCustomerRow>> Customers() => Task.FromResult(new ListResponse<ListExportTestCustomerRow>());

        public CustomerListResponse DerivedCustomers() => new();

        public ListResponse<ListExportTestOrderAliasRow> AliasOrders() => new();

        [ListExport(false)]
        public void NotExported() { }

        [ListExport(Permission = "Items:Export", MaxRows = 1)]
        public void WithPermission() { }
    }

    public class CustomerListResponse : ListResponse<ListExportTestCustomerRow>
    {
    }

    private class FakeExcelExporter : IExcelExporter
    {
        public List<ReportColumn>? Columns { get; private set; }
        public IEnumerable? Data { get; private set; }

        public byte[] Export(IEnumerable data, IEnumerable<ReportColumn> columns)
        {
            Data = data;
            Columns = [.. columns];
            return [1, 2, 3];
        }

        public byte[] Export(IEnumerable data, Type columnsType) => throw new NotImplementedException();
        public byte[] Export(IEnumerable data, Type columnsType, IEnumerable<string>? exportColumns) => throw new NotImplementedException();
    }

    private class SettingsContext(RequestHandlerSettings settings) : IRequestContext, IHasHandlerSettings
    {
        public RequestHandlerSettings HandlerSettings => settings;
        public IBehaviorProvider Behaviors => throw new NotImplementedException();
        public ITwoLevelCache Cache => throw new NotImplementedException();
        public ITextLocalizer Localizer => throw new NotImplementedException();
        public IPermissionService Permissions => throw new NotImplementedException();
        public System.Security.Claims.ClaimsPrincipal? User => null;
    }

    private class TestFilter() : ListExportFilter(Microsoft.Extensions.Options.Options.Create(new ListExportOptions()),
        new ListExportColumnsTypes(new MockTypeSource(), Microsoft.Extensions.Options.Options.Create(new PropertyItemsScriptOptions())),
        new MockPermissions(), new MockTextLocalizer())
    {
        public bool Matches(Type columnsType, string action) => IsColumnsOfList(columnsType, new ControllerActionDescriptor
        {
            MethodInfo = typeof(TestEndpoint).GetMethod(action)!,
            ControllerTypeInfo = typeof(TestEndpoint).GetTypeInfo()
        });
    }

    private class Setup
    {
        public ListExportOptions Options { get; } = new() { MaxRows = 100 };
        public HashSet<string> Granted { get; } = [];
        public RequestHandlerSettings? HandlerSettings { get; set; }
        public FakeExcelExporter Excel { get; } = new();
        public string? Header { get; set; }
        public string Action { get; set; } = nameof(TestEndpoint.List);
        public ListRequest? Request { get; set; } = new() { ExportColumns = ["Amount", "Name"] };
        public List<TestItem> Items { get; set; } =
        [
            new() { Name = "A", Amount = 12.5m, Date = new DateTime(2026, 12, 11) },
            new() { Name = "=B", Amount = -3m, Date = new DateTime(2026, 1, 2, 13, 4, 5) }
        ];
        public Exception? ActionException { get; set; }
        public IActionResult? ActionResult { get; set; }
        public bool ActionRan { get; private set; }

        public async Task<ActionExecutedContext> RunAsync()
        {
            var typeSource = new MockTypeSource(typeof(BasicPropertyProcessor), typeof(TestItemColumns), typeof(SecretColumns), typeof(PartialColumns));
            var services = new ServiceCollection();
            services.AddOptions();
            services.AddSingleton<ITwoLevelCache>(new TestTwoLevelCache());
            services.AddSingleton<ITextLocalizer>(new MockTextLocalizer(key => key == "Columns.Test.Items.Name" ? "Item name" : null!));
            services.AddSingleton<ITypeSource>(typeSource);
            services.AddSingleton<IPropertyItemProvider>(sp => new DefaultPropertyItemProvider(sp, typeSource));
            services.AddSingleton<IExcelExporter>(Excel);
            if (HandlerSettings != null)
                services.AddSingleton<IRequestContext>(new SettingsContext(HandlerSettings));
            var provider = services.BuildServiceProvider();

            var httpContext = new DefaultHttpContext { RequestServices = provider };
            if (Header != null)
                httpContext.Request.Headers[ListExportFilter.HeaderName] = Header;

            var descriptor = new ControllerActionDescriptor
            {
                MethodInfo = typeof(TestEndpoint).GetMethod(Action)!,
                ControllerTypeInfo = typeof(TestEndpoint).GetTypeInfo()
            };
            var actionContext = new ActionContext(httpContext, new RouteData(), descriptor);
            var arguments = new Dictionary<string, object?>();
            if (Request != null)
                arguments["request"] = Request;
            var executing = new ActionExecutingContext(actionContext, [], arguments, new TestEndpoint());

            var filter = new ListExportFilter(Microsoft.Extensions.Options.Options.Create(Options),
                new ListExportColumnsTypes(typeSource, Microsoft.Extensions.Options.Options.Create(new PropertyItemsScriptOptions())),
                new MockPermissions(Granted.Contains), new MockTextLocalizer());

            ActionExecutedContext? executed = null;
            await filter.OnActionExecutionAsync(executing, () =>
            {
                ActionRan = true;
                executed = new ActionExecutedContext(actionContext, [], new TestEndpoint())
                {
                    Exception = ActionException,
                    Result = ActionResult ?? new ObjectResult(new ListResponse<TestItem> { Entities = Items, TotalCount = Items.Count })
                };
                return Task.FromResult(executed);
            });

            return executed!;
        }
    }

    private static string Text(IActionResult? result)
    {
        var file = Assert.IsType<FileContentResult>(result);
        return Encoding.UTF8.GetString(file.FileContents).TrimStart('﻿');
    }

    [Fact]
    public async Task Leaves_A_List_Call_Without_The_Header_As_It_Is()
    {
        var setup = new Setup();
        var executed = await setup.RunAsync();

        Assert.True(setup.ActionRan);
        Assert.IsType<ObjectResult>(executed.Result);
        Assert.Equal(0, setup.Request!.Take);
        Assert.Null(setup.Request.IncludeColumns);
    }

    [Fact]
    public async Task Exports_The_Records_Of_The_List_As_CSV_In_The_Order_Of_The_Columns()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Items&fileName=My%20items" };
        var executed = await setup.RunAsync();

        var file = Assert.IsType<FileContentResult>(executed.Result);
        Assert.Equal("My items.csv", file.FileDownloadName);
        Assert.Equal("text/csv", file.ContentType);
        Assert.Equal("Amount,Item name\r\n12.5,A\r\n-3,'=B\r\n", Text(executed.Result));
        Assert.Equal(2, executed.HttpContext.Items[ListExportFilter.RowCountItemKey]);
    }

    [Theory]
    [InlineData("format=xlsx&columns=Test.Items&timeZone=Asia/Tokyo", "Europe/Istanbul", 9)]
    [InlineData("format=xlsx&columns=Test.Items", "Europe/Istanbul", 3)]
    [InlineData("format=xlsx&columns=Test.Items&timeZone=Unknown/Zone", null, null)]
    [InlineData("format=xlsx&columns=Test.Items", null, null)]
    public async Task Gives_The_Time_Zone_Of_The_User_To_The_Excel_Renderer(string header, string? requestZone, int? hours)
    {
        var setup = new Setup { Header = header };
        setup.Request!.TimeZone = requestZone;
        var executed = await setup.RunAsync();

        Assert.IsType<FileContentResult>(executed.Result);
        var zone = executed.HttpContext.Items[DataReportExcelRenderer.TimeZoneItemKey] as TimeZoneInfo;
        Assert.Equal(hours, zone?.BaseUtcOffset.Hours);
    }

    [Fact]
    public async Task Asks_The_List_For_All_The_Records_Up_To_The_Limit_And_The_Columns_Of_The_Export()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Items" };
        setup.Request!.Take = 500;
        setup.Request.Skip = 50;
        setup.Request.ExcludeEntities = true;
        await setup.RunAsync();

        Assert.Equal(101, setup.Request.Take);
        Assert.Equal(50, setup.Request.Skip);
        Assert.False(setup.Request.ExcludeEntities);
        Assert.True(setup.Request.ExcludeTotalCount);
        Assert.Equal(["Amount", "Name"], setup.Request.IncludeColumns!.OrderBy(x => x));
        // the limit of the export replaces the paging limits of the handler
        Assert.True(setup.Request.IsPagingLimitsSuppressed());
    }

    [Fact]
    public async Task Answers_Info_With_The_Count_And_The_Limits_Without_Reading_The_Records()
    {
        var setup = new Setup
        {
            Header = "format=info&columns=Test.Items",
            HandlerSettings = new RequestHandlerSettings { DefaultPageSize = 20, MaxPageSize = 50 },
            ActionResult = new ObjectResult(new ListResponse<TestItem> { TotalCount = 1234 })
        };
        setup.Request!.Take = 10;
        setup.Request.IncludeColumns = ["Name"];
        var executed = await setup.RunAsync();

        Assert.True(setup.Request.ExcludeEntities);
        Assert.False(setup.Request.ExcludeTotalCount);
        Assert.Equal(ColumnSelection.KeyOnly, setup.Request.ColumnSelection);
        Assert.Null(setup.Request.IncludeColumns);
        Assert.False(setup.Request.IsPagingLimitsSuppressed());

        var info = Assert.IsType<ListExportInfoResponse>(Assert.IsType<ObjectResult>(executed.Result).Value);
        Assert.Equal(1234, info.TotalCount);
        Assert.Equal(100, info.MaxRows);
        // a request for all the records gets the default page, which the maximum then limits
        Assert.Equal(20, info.MaxListRows);
        Assert.Equal(["xlsx", "csv"], info.Formats);
    }

    [Fact]
    public async Task Answers_Info_Without_A_Columns_Key_And_Without_Limits()
    {
        var setup = new Setup { Header = "format=info" };
        setup.Options.MaxRows = 0;
        var executed = await setup.RunAsync();

        var info = Assert.IsType<ListExportInfoResponse>(Assert.IsType<ObjectResult>(executed.Result).Value);
        Assert.Equal(2, info.TotalCount);
        Assert.Null(info.MaxRows);
        Assert.Null(info.MaxListRows);
    }

    [Fact]
    public async Task Checks_The_Permissions_And_The_Attribute_For_Info_Too()
    {
        var setup = new Setup { Header = "format=info&columns=Test.Secret" };
        await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);
        Assert.False(setup.ActionRan);

        setup = new Setup { Header = "format=info", Action = nameof(TestEndpoint.NotExported) };
        await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);

        setup = new Setup { Header = "format=info", Action = nameof(TestEndpoint.WithPermission) };
        await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);
        Assert.False(setup.ActionRan);
    }

    [Fact]
    public async Task Keeps_A_Smaller_Page_That_The_Caller_Asked_For()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Items" };
        setup.Request!.Take = 10;
        await setup.RunAsync();

        Assert.Equal(10, setup.Request.Take);

        setup.Request.Take = 0;
        await setup.RunAsync();
        Assert.Equal(101, setup.Request.Take);
    }

    [Fact]
    public async Task Exports_As_Excel_With_The_Columns_Of_The_Columns_Type()
    {
        var setup = new Setup { Header = "format=xlsx&columns=Test.Items" };
        setup.Request!.ExportColumns = null;
        var executed = await setup.RunAsync();

        var file = Assert.IsType<FileContentResult>(executed.Result);
        Assert.Equal("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", file.ContentType);
        Assert.EndsWith(".xlsx", file.FileDownloadName, StringComparison.Ordinal);
        Assert.StartsWith("Items_", file.FileDownloadName, StringComparison.Ordinal);
        Assert.Equal(["Name", "Amount", "Date"], setup.Excel.Columns!.Select(x => x.Name));
        Assert.Equal("Item name", setup.Excel.Columns![0].Title);
        Assert.Same(setup.Items, setup.Excel.Data);
    }

    [Fact]
    public async Task Leaves_Out_The_Line_Of_The_Titles_Of_A_CSV_When_Asked()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Items&header=false" };
        var executed = await setup.RunAsync();

        Assert.Equal("12.5,A\r\n-3,'=B\r\n", Text(executed.Result));
    }

    [Theory]
    [InlineData("format=pdf&columns=Test.Items")]
    [InlineData("columns=Test.Items")]
    [InlineData("format=csv&columns=Test.Unknown")]
    [InlineData("format=csv")]
    public async Task Refuses_An_Unknown_Format_Or_Columns_Key_Before_The_List_Runs(string header)
    {
        var setup = new Setup { Header = header };

        await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);
        Assert.False(setup.ActionRan);
    }

    [Fact]
    public async Task Requires_The_Permission_Of_The_Columns_Script()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Secret" };

        var error = await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);
        Assert.Equal("AccessDenied", error.ErrorCode);
        Assert.False(setup.ActionRan);

        setup.Granted.Add("Secret:Read");
        setup.Request!.ExportColumns = ["Name"];
        var executed = await setup.RunAsync();
        Assert.Equal("Name\r\nA\r\n'=B\r\n", Text(executed.Result));
    }

    [Fact]
    public async Task Refuses_An_Export_That_The_Options_Turn_Off()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Items" };
        setup.Options.Enabled = false;

        var error = await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);
        Assert.Equal("ListExportNotAllowed", error.ErrorCode);
        Assert.False(setup.ActionRan);
    }

    [Fact]
    public async Task Refuses_An_Export_That_The_Attribute_Of_The_Action_Turns_Off()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Items", Action = nameof(TestEndpoint.NotExported) };

        await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);
        Assert.False(setup.ActionRan);
    }

    [Fact]
    public async Task Requires_The_Permissions_Of_The_Options_And_Of_The_Attribute()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Items", Action = nameof(TestEndpoint.WithPermission) };
        setup.Options.Permission = "Export";
        setup.Granted.Add("Items:Export");
        await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);

        setup.Granted.Remove("Items:Export");
        setup.Granted.Add("Export");
        await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);
        Assert.False(setup.ActionRan);
    }

    [Fact]
    public async Task Refuses_An_Export_With_More_Rows_Than_The_Limit()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Items", Action = nameof(TestEndpoint.WithPermission) };
        setup.Granted.Add("Items:Export");

        var error = await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);
        Assert.Equal("ListExportTooManyRows", error.ErrorCode);
        // the limit of the attribute, and one more row to tell that there are more
        Assert.Equal(2, setup.Request!.Take);
    }

    [Fact]
    public async Task Refuses_An_Action_That_Is_Not_A_List()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Items", Request = null };
        await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);
        Assert.False(setup.ActionRan);

        setup = new Setup { Header = "format=csv&columns=Test.Items", ActionResult = new ObjectResult(new RetrieveResponse<TestItem>()) };
        await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);
    }

    [Fact]
    public async Task Leaves_An_Error_Of_The_List_To_The_Endpoint()
    {
        var error = new InvalidOperationException("failed");
        var setup = new Setup { Header = "format=csv&columns=Test.Items", ActionException = error };
        var executed = await setup.RunAsync();
        Assert.Same(error, executed.Exception);

        var response = new ServiceResponse { Error = new ServiceError { Code = "X" } };
        setup = new Setup { Header = "format=csv&columns=Test.Items", ActionResult = new ObjectResult(response) };
        executed = await setup.RunAsync();
        Assert.Same(response, Assert.IsType<ObjectResult>(executed.Result).Value);

        // a list response that has an error is not exported as an empty file
        var listError = new ListResponse<TestItem> { Error = new ServiceError { Code = "Y" } };
        setup = new Setup { Header = "format=csv&columns=Test.Items", ActionResult = new ObjectResult(listError) };
        executed = await setup.RunAsync();
        Assert.Same(listError, Assert.IsType<ObjectResult>(executed.Result).Value);
    }

    [Fact]
    public async Task Refuses_A_Column_That_The_List_Does_Not_Have()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Items" };
        setup.Request!.ExportColumns = ["Name", "Password"];
        var error = await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);
        Assert.Contains("Password", error.Message);
        Assert.False(setup.ActionRan);
    }

    [Fact]
    public async Task Leaves_Out_The_Columns_That_The_User_Cant_Read()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Partial" };
        setup.Request!.ExportColumns = null;
        Assert.Equal("Name\r\nA\r\n'=B\r\n", Text((await setup.RunAsync()).Result));
        Assert.Equal(["Name"], setup.Request.IncludeColumns!);

        setup.Request.ExportColumns = ["Name", "Amount"];
        var error = await Assert.ThrowsAsync<ValidationError>(setup.RunAsync);
        Assert.Contains("Amount", error.Message);

        setup.Granted.Add("Amount:Read");
        Assert.Equal("Name,Amount\r\nA,12.5\r\n'=B,-3\r\n", Text((await setup.RunAsync()).Result));
    }

    [Fact]
    public async Task Accepts_The_Largest_Limit()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Items" };
        setup.Options.MaxRows = int.MaxValue;
        await setup.RunAsync();
        Assert.Equal(int.MaxValue, setup.Request!.Take);
    }

    [Fact]
    public async Task Reads_All_The_Columns_When_The_Request_Names_None_And_The_Ones_It_Excludes()
    {
        var setup = new Setup { Header = "format=csv&columns=Test.Items" };
        setup.Request!.ExportColumns = null;
        setup.Request.ExcludeColumns = ["Date", "Other"];
        await setup.RunAsync();
        Assert.Equal(["Amount", "Date", "Name"], setup.Request.IncludeColumns!.OrderBy(x => x));
        Assert.Equal(["Other"], setup.Request.ExcludeColumns);
    }

    [Fact]
    public void Requires_The_Columns_To_Be_Of_The_Table_Of_The_List()
    {
        var filter = new TestFilter();
        Assert.True(filter.Matches(typeof(OrderColumns), nameof(TestEndpoint.Orders)));
        Assert.False(filter.Matches(typeof(OrderColumns), nameof(TestEndpoint.Customers)));
        Assert.False(filter.Matches(typeof(OrderColumns), nameof(TestEndpoint.DerivedCustomers)));
        // the same table, with a schema and quotes
        Assert.True(filter.Matches(typeof(OrderColumns), nameof(TestEndpoint.AliasOrders)));
        // not known: the list returns no row, or the columns have no row
        Assert.True(filter.Matches(typeof(OrderColumns), nameof(TestEndpoint.List)));
        Assert.True(filter.Matches(typeof(TestItemColumns), nameof(TestEndpoint.Customers)));
    }

    [Theory]
    [InlineData("a:b*c?d|e", "abcde")]
    [InlineData("Orders 2026-12-11", "Orders 2026-12-11")]
    [InlineData("../a/b\"c<d>", "abcd")]
    [InlineData("  name. ", "name")]
    public void Gets_A_File_Name_That_Is_Safe_To_Use(string fileName, string expected)
    {
        Assert.Equal(expected, ListExportFilter.GetFileName(fileName, "Northwind.Order"));
    }

    [Fact]
    public void Names_A_File_By_The_Columns_Key_When_It_Has_No_Name()
    {
        Assert.Matches("^Order_[0-9]{8}_[0-9]{6}$", ListExportFilter.GetFileName(null, "Northwind.Order"));
        Assert.Matches("^Export_[0-9]{8}_[0-9]{6}$", ListExportFilter.GetFileName("", "Odd-Key"));
    }
}
