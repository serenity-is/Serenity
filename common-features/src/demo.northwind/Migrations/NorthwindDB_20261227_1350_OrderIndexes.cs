using FluentMigrator;

namespace Serenity.Demo.Northwind.Migrations;

/// <summary>
/// Adds the indexes for the orders of a customer and the lines of an order, as not all databases have one for
/// a foreign key. Without them, all the records are read to find the ones of a customer or an order.
/// </summary>
[NorthwindDB, MigrationKey(20261227_1350)]
public class NorthwindDB_20261227_1350_OrderIndexes : Migration
{
    public override void Up()
    {
        if (!Schema.Table("Orders").Index("IX_Orders_CustomerID").Exists())
            Create.Index("IX_Orders_CustomerID")
                .OnTable("Orders")
                .OnColumn("CustomerID").Ascending();

        if (!Schema.Table("OrderDetails").Index("IX_OrderDetails_OrderID").Exists())
            Create.Index("IX_OrderDetails_OrderID")
                .OnTable("OrderDetails")
                .OnColumn("OrderID").Ascending();
    }

    public override void Down()
    {
        // not removed, as MySQL uses them for the foreign keys
    }
}
