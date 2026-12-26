using Serenity.Demo.Northwind;
using System.Data;

namespace Serenity.Demo.BasicSamples.Endpoints;

[ServiceAuthorize(typeof(OrderRow)), Route("Services/Serenity.Demo.BasicSamples/[action]")]
[ConnectionKey(typeof(OrderRow))]
public class BasicSamplesEndpoint : ServiceEndpoint
{
    /// <summary>The number of the orders of each shipper by the month of the year, for the orders of all years.</summary>
    [HttpPost]
#pragma warning disable IDE0060 // Remove unused parameter
    public OrdersByShipperResponse OrdersByShipper(IDbConnection connection, OrdersByShipperRequest request)
#pragma warning restore IDE0060 // Remove unused parameter
    {
        var fld = OrderRow.Fields;

        var response = new OrdersByShipperResponse();
        var shippers = connection.List<ShipperRow>(q => q.SelectTableFields().OrderBy(ShipperRow.Fields.CompanyName));
        response.ShipperKeys = [.. shippers.Select(x => "s" + x.ShipperID!.Value)];
        response.ShipperLabels = [.. shippers.Select(x => x.CompanyName)];

        var monthExpr = new DatePartAttribute(DateParts.Month, fld.OrderDate.Expression)
            .ToString(connection.GetDialect());

        var byMonth = connection.Query(
            new SqlQuery()
                .From(fld)
                .Select(monthExpr, "Month")
                .Select(Sql.Count(), "Count")
                .Select(fld.ShipVia, "ShipVia")
                .GroupBy(monthExpr)
                .GroupBy(fld.ShipVia)
                .Where(
                    fld.OrderDate.IsNotNull() &
                    fld.ShipVia.IsNotNull()))
                .ToDictionary(x => new Tuple<int, int>((int)x.Month, (int)x.ShipVia), x => (int)x.Count);

        response.Values = [];
        for (var month = 1; month <= 12; month++)
        {
            var d = new Dictionary<string, object?>
            {
                ["Month"] = new DateTime(1999, month, 1)
                    .ToString("MMM", CultureInfo.CurrentCulture)
            };

            foreach (var p in shippers)
                d["s" + p.ShipperID] = byMonth.TryGetValue(
                    new Tuple<int, int>(month, p.ShipperID!.Value), out int mc) ? mc : 0;

            response.Values.Add(d);
        }

        return response;
    }
}
