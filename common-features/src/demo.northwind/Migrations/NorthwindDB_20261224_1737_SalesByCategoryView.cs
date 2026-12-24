using FluentMigrator;

namespace Serenity.Demo.Northwind.Migrations;

/// <summary>
/// Creates the view of the sales by category on the databases that didn't have it, and replaces the one of SQLite, which only had the
/// sales of 1997, while the sample orders have recent dates.
/// </summary>
[NorthwindDB, MigrationKey(20261224_1737)]
public class NorthwindDB_20261224_1737_SalesByCategoryView : Migration
{
    public override void Up()
    {
        if (this.IsSqlServer())
            return;

        if (this.IsSqlite())
            Execute.Sql("DROP VIEW IF EXISTS [SalesByCategory]");

        var dialect = this.GetDialect();
        string q(string name) => dialect.QuoteIdentifier(name);

        // these are money and double precision there, which can't be multiplied
        string number(string expression) => dialect.ServerType == nameof(ServerType.Postgres) ? $"CAST({expression} AS NUMERIC)" : expression;

        var view = $"CREATE VIEW {q("SalesByCategory")} AS " +
            $"SELECT c.{q("CategoryID")}, c.{q("CategoryName")}, p.{q("ProductName")}, " +
            $"CAST(SUM({number($"d.{q("UnitPrice")}")} * d.{q("Quantity")} * (1 - {number($"d.{q("Discount")}")})) AS DECIMAL(18, 4)) AS {q("ProductSales")} " +
            $"FROM {q("Categories")} c " +
            $"INNER JOIN {q("Products")} p ON p.{q("CategoryID")} = c.{q("CategoryID")} " +
            $"INNER JOIN {q("OrderDetails")} d ON d.{q("ProductID")} = p.{q("ProductID")} " +
            $"GROUP BY c.{q("CategoryID")}, c.{q("CategoryName")}, p.{q("ProductName")}";

        if (this.IsOracle())
            // a user can have the right to create tables but not views there, and the application should still start
            view = $"""
                BEGIN
                    EXECUTE IMMEDIATE '{view}';
                EXCEPTION
                    WHEN OTHERS THEN
                        IF SQLCODE <> -1031 THEN
                            RAISE;
                        END IF;
                END;
                """;

        Execute.Sql(view);
    }

    public override void Down()
    {
    }
}
