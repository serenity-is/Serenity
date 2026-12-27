using Microsoft.AspNetCore.Builder;

namespace Serene;

public class RowExpressionTests
{
    [Fact]
    public void Expressions_Of_Rows_Work_In_All_Databases()
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions()
        {
            EnvironmentName = "Development",
            ApplicationName = typeof(Startup).Assembly.GetName().Name
        });
        var rowTypes = builder.Services.AddApplicationPartsTypeSource().GetTypesWithInterface(typeof(IRow)).ToArray();
        Assert.Contains(typeof(Serenity.Demo.Northwind.OrderRow), rowTypes);

        Assert.Empty(RowExpressionList.FindProblems(rowTypes));
    }
}
