namespace Serenity.CodeGenerator
{
    public partial class ApplicationMetadataTests
    {
        [Fact]
        public void Strips_Leading_Slash_From_Route()
        {
            var metadata = CreateMetadata();
            var row = metadata.GetRowByTablename("Local")!;

            Assert.Equal("AppMeta/Local/List", row.ListServiceRoute);
        }

        [Fact]
        public void Uses_The_Route_Of_The_List_Action()
        {
            var row = CreateMetadata().GetRowByTablename("AppMetaOwnRoute")!;
            Assert.Equal("Services/AppMeta/Other/List", row.ListServiceRoute);
        }

        [Fact]
        public void Finds_A_Row_Without_A_Schema_When_There_Is_No_Default_One()
        {
            Assert.Equal("OwnRouteRow", CreateMetadata().GetRowByTablename("SCOTT.APPMETAOWNROUTE")?.ClassName);
            Assert.Null(CreateMetadata(x => x.DefaultSchema = "dbo").GetRowByTablename("other.AppMetaOwnRoute"));
            Assert.NotNull(CreateMetadata(x => x.DefaultSchema = "dbo").GetRowByTablename("dbo.AppMetaOwnRoute"));
        }

        [Fact]
        public void Ignores_Route_Without_Action_Placeholder()
        {
            var metadata = CreateMetadata();
            var row = metadata.GetRowByTablename("Plain")!;

            Assert.Equal("PlainRow", row.ClassName);
            Assert.Null(row.ListServiceRoute);
        }
    }
}
