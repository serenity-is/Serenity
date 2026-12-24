namespace Serenity.Demo.Northwind;

/// <summary>
/// Gets the gross sales of the customers by product, with the CustomerGrossSales stored procedure on SQL Server, and with the same
/// query on the other databases, where the sample database doesn't have the procedure.
/// </summary>
public static class CustomerGrossSalesQuery
{
    /// <summary>
    /// Lists the gross sales.
    /// </summary>
    /// <param name="connection">The connection.</param>
    /// <param name="startDate">The first order date, or null for all.</param>
    /// <param name="endDate">The last order date, or null for all.</param>
    public static List<CustomerGrossSalesRow> List(IDbConnection connection, DateTime? startDate, DateTime? endDate)
    {
        ArgumentNullException.ThrowIfNull(connection);

        if (connection.GetDialect().ServerType == nameof(ServerType.SqlServer))
            return connection.Query<CustomerGrossSalesRow>("CustomerGrossSales", param: new { startDate, endDate },
                commandType: System.Data.CommandType.StoredProcedure).ToList();

        var o = OrderRow.Fields.As("o");
        var c = CustomerRow.Fields.As("c");
        var d = OrderDetailRow.Fields.As("d");
        var p = ProductRow.Fields.As("p");
        var amount = "SUM(" + d.UnitPrice.Expression + " * " + d.Quantity.Expression + ")";

        var query = new SqlQuery()
            .Dialect(connection.GetDialect())
            .From(o)
            .LeftJoin(c, c.CustomerID == o.CustomerID)
            .LeftJoin(d, d.OrderID == o.OrderID)
            .LeftJoin(p, p.ProductID == d.ProductID)
            .Select(o.CustomerID.Expression, nameof(CustomerGrossSalesRow.CustomerId))
            .Select(c.ContactName.Expression, nameof(CustomerGrossSalesRow.ContactName))
            .Select(d.ProductID.Expression, nameof(CustomerGrossSalesRow.ProductId))
            .Select(p.ProductName.Expression, nameof(CustomerGrossSalesRow.ProductName))
            .Select(amount, nameof(CustomerGrossSalesRow.GrossAmount))
            .GroupBy(c.ContactName.Expression)
            .GroupBy(p.ProductName.Expression)
            .GroupBy(o.CustomerID.Expression)
            .GroupBy(d.ProductID.Expression)
            .OrderBy(c.ContactName.Expression)
            .OrderBy(amount, desc: true);

        if (startDate is not null)
            query.Where(o.OrderDate >= startDate.Value);
        if (endDate is not null)
            query.Where(o.OrderDate <= endDate.Value);

        var rows = new List<CustomerGrossSalesRow>();
        query.ForEach(connection, reader => rows.Add(new CustomerGrossSalesRow
        {
            CustomerId = reader.AsString(0),
            ContactName = reader.AsString(1),
            ProductId = reader.AsInt32(2),
            ProductName = reader.AsString(3),
            GrossAmount = reader.IsDBNull(4) ? null : Convert.ToDecimal(reader.GetValue(4), CultureInfo.InvariantCulture)
        }));
        return rows;
    }
}
