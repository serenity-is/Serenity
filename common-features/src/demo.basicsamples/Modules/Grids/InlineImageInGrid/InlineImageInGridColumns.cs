namespace Serenity.Demo.BasicSamples.Columns;

[ColumnsScript("BasicSamples.InlineImageInGrid")]
[BasedOnRow(typeof(Northwind.ProductRow), CheckNames = true)]
public class InlineImageInGridColumns
{
    [EditLink, DisplayText(TextKey = "Db.Shared.RecordId"), AlignRight]
    public string? ProductID { get; set; }
    [EditLink, Width(250)]
    public string? ProductName { get; set; }
    [InlineImageFormatter, Width(250)]
    public string? ProductImage { get; set; }
    [DisplayText("Thumbnail"), NotMapped, InlineImageFormatter(FileProperty = "ProductImage", Thumb = true), Width(200)]
    public string? ProductThumbnail { get; set; }
}