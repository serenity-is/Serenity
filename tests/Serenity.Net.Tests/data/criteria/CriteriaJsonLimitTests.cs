using Newtonsoft.Json;
using System.Text;

namespace Serenity.Data;

public class CriteriaJsonLimitTests
{
    [Fact]
    public void Nested_Criteria_Are_Read_Without_Copying_The_Rest_At_Each_Level()
    {
        const int depth = 25;
        var json = new StringBuilder();
        for (var i = 0; i < depth; i++)
            json.Append("[\"not\",");
        json.Append("[[\"a\"],\"in\",[[").Append(string.Join(",", Enumerable.Range(0, 50_000))).Append("]]]");
        json.Append(']', depth);

        // System.Text.Json allows 64 levels
        var before = GC.GetAllocatedBytesForCurrentThread();
        var criteria = JSON.Parse<BaseCriteria>(json.ToString());
        var allocated = GC.GetAllocatedBytesForCurrentThread() - before;

        Assert.NotNull(criteria);
        Assert.InRange(allocated, 0, 60L * json.Length);
    }

    [Fact]
    public void A_Number_With_Too_Many_Digits_Is_Refused()
    {
        Assert.ThrowsAny<Exception>(() => JSON.Parse<BaseCriteria>("[[\"a\"],\"=\"," + new string('9', 100_000) + "]"));
        Assert.NotNull(JSON.Parse<BaseCriteria>("[[\"a\"],\"=\"," + new string('9', 30) + "]"));
    }

    [Fact]
    public void A_Long_List_Of_Dates_Is_Read_In_Linear_Time()
    {
        // each date was replaced by a search from the start of the list before, which took minutes for this one
        var json = "[[\"a\"],\"in\",[[" + string.Join(",", Enumerable.Repeat("\"2026-01-02T03:04:05Z\"", 200_000)) + "]]]";
        var watch = System.Diagnostics.Stopwatch.StartNew();
        var criteria = JsonConvert.DeserializeObject<BaseCriteria>(json, new JsonCriteriaConverter());

        Assert.NotNull(criteria);
        Assert.InRange(watch.Elapsed.TotalSeconds, 0, 20);
    }
}
