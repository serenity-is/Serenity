using System.Globalization;
using System.Text.Json;

namespace Serenity.Data;

public class StreamFieldTests
{
    private static AllFieldsRow NewRow() => new();

    [Fact]
    public void Constructor_SetsBasicProperties()
    {
        var fields = new AllFieldsRow.RowFields();
        var field = new StreamField(fields, "Test", "Db.Test", 100, FieldFlags.NotNull);

        Assert.Equal("Test", field.Name);
        Assert.Equal(FieldType.Stream, field.Type);
        Assert.Equal(100, field.Size);
        Assert.Equal(FieldFlags.NotNull, field.Flags);
        Assert.Equal("T0.[Test]", field.Expression);
        Assert.Same(fields, field.Fields);
        Assert.Equal(21, field.Index);
        Assert.Equal("Db.Testing.AllFields.Test", field.AutoTextKey);
    }

    [Fact]
    public void Constructor_StandaloneField_HasIndexMinusOne()
    {
        var field = new StreamField(null, "Test");
        Assert.Equal(-1, field.Index);
    }

    [Fact]
    public void Factory_CreatesField()
    {
        var fields = new AllFieldsRow.RowFields();
        var field = StreamField.Factory(fields, "Test", null, 0, FieldFlags.Default, null, null);
        Assert.IsType<StreamField>(field);
        Assert.Equal("Test", field.Name);
    }

    [Fact]
    public void Indexer_GetSet_Works()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var stream = new System.IO.MemoryStream([1, 2]);
        field[row] = stream;
        Assert.Same(stream, field[row]);
        Assert.True(row.IsAssigned(field));
    }

    [Fact]
    public void GetFromReader_Null_SetsNull()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        using var reader = new MockDbDataReader([new { AStream = (byte[]?)null }]);
        reader.Read();
        field.GetFromReader(reader, 0, row);
        Assert.Null(field[row]);
        Assert.True(row.IsAssigned(field));
    }

    [Fact]
    public void GetFromReader_Value_SetsValue()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        using var reader = new MockDbDataReader(new { AStream = (byte[]?)[1, 2] });
        reader.Read();
        field.GetFromReader(reader, 0, row);
        Assert.Equal(new byte[] { 1, 2 }, ((System.IO.MemoryStream)field[row]).ToArray());
    }

    [Fact]
    public void GetFromReader_GetBytesOnlyReader_HonorsPartialReads()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        using var reader = new GetBytesOnlyDataReader([1, 2, 3, 4, 5], 2);
        reader.Read();
        field.GetFromReader(reader, 0, row);
        Assert.Equal(new byte[] { 1, 2, 3, 4, 5 }, ((System.IO.MemoryStream)field[row]).ToArray());
    }

    [Fact]
    public void GetFromReader_NullReader_Throws()
    {
        var row = NewRow();
        Assert.Throws<ArgumentNullException>(() => AllFieldsRow.Fields.AStream.GetFromReader(null, 0, row));
    }

    [Fact]
    public void IndexCompare_Compares_The_Content_And_Keeps_The_Positions()
    {
        var row1 = NewRow();
        var row2 = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var bytes = Enumerable.Range(0, 10000).Select(x => (byte)x).ToArray();
        field[row1] = new System.IO.MemoryStream(bytes) { Position = 5 };
        field[row2] = new System.IO.MemoryStream([.. bytes]) { Position = 7 };
        Assert.Equal(0, field.IndexCompare(row1, row2));
        Assert.Equal(5, field[row1].Position);
        Assert.Equal(7, field[row2].Position);

        byte[] other = [.. bytes];
        other[9999]++;
        field[row2] = new System.IO.MemoryStream(other);
        Assert.True(field.IndexCompare(row1, row2) < 0);

        field[row2] = new System.IO.MemoryStream(bytes[..4096]);
        Assert.True(field.IndexCompare(row1, row2) > 0);
    }

    [Fact]
    public void IndexCompare_Does_Not_Read_A_Stream_That_Can_Not_Seek()
    {
        var row1 = NewRow();
        var row2 = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        using var inner = new System.IO.MemoryStream([1]);
        field[row1] = new System.IO.Compression.DeflateStream(inner, System.IO.Compression.CompressionMode.Decompress);
        field[row2] = new System.IO.MemoryStream([1]);

        Assert.NotEqual(0, field.IndexCompare(row1, row2));
        Assert.Equal(0, field.IndexCompare(row1, row1));
        Assert.Equal(0, inner.Position);
    }

    [Fact]
    public void CopyStream_CopiesBytes()
    {
        using var source = new System.IO.MemoryStream([1, 2, 3]);
        using var dest = new System.IO.MemoryStream();
        StreamField.CopyStream(source, dest);
        Assert.Equal(new byte[] { 1, 2, 3 }, dest.ToArray());
    }

    [Fact]
    public void CopyStream_NullSource_Throws()
    {
        Assert.Throws<ArgumentNullException>(() => StreamField.CopyStream(null, new System.IO.MemoryStream()));
    }

    [Fact]
    public void CopyStream_NullDest_Throws()
    {
        Assert.Throws<ArgumentNullException>(() => StreamField.CopyStream(new System.IO.MemoryStream(), null));
    }

    [Fact]
    public void ValueToJson_Newtonsoft_WritesValue()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        field[row] = new System.IO.MemoryStream([1, 2]);
        using var sw = new System.IO.StringWriter();
        using var writer = new Newtonsoft.Json.JsonTextWriter(sw);
        field.ValueToJson(writer, row, Newtonsoft.Json.JsonSerializer.CreateDefault());
        writer.Flush();
        Assert.Equal("\"AQI=\"", sw.ToString());
    }

    [Fact]
    public void ValueToJson_Newtonsoft_WritesNull()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        using var sw = new System.IO.StringWriter();
        using var writer = new Newtonsoft.Json.JsonTextWriter(sw);
        field.ValueToJson(writer, row, Newtonsoft.Json.JsonSerializer.CreateDefault());
        writer.Flush();
        Assert.Equal("null", sw.ToString());
    }

    [Fact]
    public void ValueToJson_Newtonsoft_EmptyStream_WritesNull()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        field[row] = new System.IO.MemoryStream();
        using var sw = new System.IO.StringWriter();
        using var writer = new Newtonsoft.Json.JsonTextWriter(sw);
        field.ValueToJson(writer, row, Newtonsoft.Json.JsonSerializer.CreateDefault());
        writer.Flush();
        Assert.Equal("null", sw.ToString());
    }

    [Fact]
    public void ValueFromJson_Newtonsoft_Null_SetsNull()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        using var reader = new Newtonsoft.Json.JsonTextReader(new System.IO.StringReader("null"));
        reader.Read();
        field.ValueFromJson(reader, row, Newtonsoft.Json.JsonSerializer.CreateDefault());
        Assert.Null(field[row]);
    }

    [Fact]
    public void ValueFromJson_Newtonsoft_Base64String_Parses()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        using var reader = new Newtonsoft.Json.JsonTextReader(new System.IO.StringReader("\"AQI=\""));
        reader.Read();
        field.ValueFromJson(reader, row, Newtonsoft.Json.JsonSerializer.CreateDefault());
        Assert.Equal(new byte[] { 1, 2 }, ((System.IO.MemoryStream)field[row]).ToArray());
    }

    [Fact]
    public void ValueFromJson_Newtonsoft_UnexpectedToken_Throws()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        using var reader = new Newtonsoft.Json.JsonTextReader(new System.IO.StringReader("{\"a\":1}"));
        reader.Read();
        Assert.Throws<Newtonsoft.Json.JsonSerializationException>(() => field.ValueFromJson(reader, row, Newtonsoft.Json.JsonSerializer.CreateDefault()));
    }

    [Fact]
    public void ValueFromJson_Newtonsoft_NullReader_Throws()
    {
        var row = NewRow();
        Assert.Throws<ArgumentNullException>(() => AllFieldsRow.Fields.AStream.ValueFromJson(null, row, Newtonsoft.Json.JsonSerializer.CreateDefault()));
    }

    [Fact]
    public void ValueFromJson_Stj_Null_SetsNull()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var bytes = Encoding.UTF8.GetBytes("null");
        var reader = new Utf8JsonReader(bytes);
        reader.Read();
        field.ValueFromJson(ref reader, row, new JsonSerializerOptions());
        Assert.Null(field[row]);
    }

    [Fact]
    public void ValueFromJson_Stj_Base64String_Parses()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var bytes = Encoding.UTF8.GetBytes("\"AQI=\"");
        var reader = new Utf8JsonReader(bytes);
        reader.Read();
        field.ValueFromJson(ref reader, row, new JsonSerializerOptions());
        Assert.Equal(new byte[] { 1, 2 }, ((System.IO.MemoryStream)field[row]).ToArray());
    }

    [Fact]
    public void ValueFromJson_Stj_EmptyString_SetsNull()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var bytes = Encoding.UTF8.GetBytes("\"\"");
        var reader = new Utf8JsonReader(bytes);
        reader.Read();
        field.ValueFromJson(ref reader, row, new JsonSerializerOptions());
        Assert.Null(field[row]);
    }

    [Fact]
    public void ValueFromJson_Stj_UnexpectedToken_Throws()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var bytes = Encoding.UTF8.GetBytes("{\"a\":1}");
        var ex = Record.Exception(() =>
        {
            var reader = new Utf8JsonReader(bytes);
            reader.Read();
            field.ValueFromJson(ref reader, row, new JsonSerializerOptions());
        });
        Assert.IsType<JsonException>(ex);
    }

    [Fact]
    public void ValueToJson_Stj_WritesValue()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        field[row] = new System.IO.MemoryStream([1, 2]);
        using var ms = new System.IO.MemoryStream();
        using var writer = new Utf8JsonWriter(ms);
        field.ValueToJson(writer, row, new JsonSerializerOptions());
        writer.Flush();
        Assert.Equal("\"AQI=\"", Encoding.UTF8.GetString(ms.ToArray()));
    }

    [Fact]
    public void ValueToJson_Stj_WritesNull()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        using var ms = new System.IO.MemoryStream();
        using var writer = new Utf8JsonWriter(ms);
        field.ValueToJson(writer, row, new JsonSerializerOptions());
        writer.Flush();
        Assert.Equal("null", Encoding.UTF8.GetString(ms.ToArray()));
    }

    [Fact]
    public void ValueToJson_Stj_EmptyStream_WritesNull()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        field[row] = new System.IO.MemoryStream();
        using var ms = new System.IO.MemoryStream();
        using var writer = new Utf8JsonWriter(ms);
        field.ValueToJson(writer, row, new JsonSerializerOptions());
        writer.Flush();
        Assert.Equal("null", Encoding.UTF8.GetString(ms.ToArray()));
    }

    [Fact]
    public void ValueToJson_Stj_DoesNotConsumeStream()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var stream = new System.IO.MemoryStream([1, 2]);
        stream.Position = 0;
        field[row] = stream;

        using var ms1 = new System.IO.MemoryStream();
        using (var writer1 = new Utf8JsonWriter(ms1))
        {
            field.ValueToJson(writer1, row, new JsonSerializerOptions());
        }

        Assert.Equal(0, stream.Position);

        using var ms2 = new System.IO.MemoryStream();
        using (var writer2 = new Utf8JsonWriter(ms2))
        {
            field.ValueToJson(writer2, row, new JsonSerializerOptions());
        }

        Assert.Equal(Encoding.UTF8.GetString(ms1.ToArray()), Encoding.UTF8.GetString(ms2.ToArray()));
    }

    [Fact]
    public void Copy_CopiesValue()
    {
        var source = NewRow();
        var target = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var stream = new System.IO.MemoryStream([1, 2]);
        field[source] = stream;
        field.Copy(source, target);
        Assert.Same(stream, field[target]);
    }

    [Fact]
    public void CopyNoAssignment_CopiesWithoutAssignment()
    {
        var source = NewRow();
        var target = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var stream = new System.IO.MemoryStream([1, 2]);
        field[source] = stream;
        field.CopyNoAssignment(source, target);
        Assert.Same(stream, field[target]);
        Assert.False(target.IsAssigned(field));
    }

    [Fact]
    public void AsObject_SetsValue()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var stream = new System.IO.MemoryStream([1, 2]);
        field.AsObject(row, stream);
        Assert.Same(stream, field[row]);
        field.AsObject(row, null);
        Assert.Null(field[row]);
    }

    [Fact]
    public void IsNull_Works()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        Assert.True(field.IsNull(row));
        field[row] = new System.IO.MemoryStream([1, 2]);
        Assert.False(field.IsNull(row));
    }

    [Fact]
    public void ConvertValue_PassesThrough()
    {
        var field = AllFieldsRow.Fields.AStream;
        var stream = new System.IO.MemoryStream([1, 2]);
        Assert.Same(stream, field.ConvertValue(stream, CultureInfo.InvariantCulture));
        Assert.Null(field.ConvertValue(null, CultureInfo.InvariantCulture));
    }

    [Fact]
    public void AsSqlValue_Null_ReturnsSqlBinaryNull()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var value = field.AsSqlValue(row);
        Assert.IsType<System.Data.SqlTypes.SqlBinary>(value);
        Assert.True(((System.Data.SqlTypes.SqlBinary)value).IsNull);
    }

    [Fact]
    public void AsSqlValue_Value_ReturnsStream()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var stream = new System.IO.MemoryStream([1, 2]);
        field[row] = stream;
        Assert.Same(stream, field.AsSqlValue(row));
    }

    private static StreamField SizedField(int size)
    {
        var fields = new AllFieldsRow.RowFields();
        fields.AStream.Size = size;
        return fields.AStream;
    }

    [Fact]
    public void ValueFromJson_Newtonsoft_Base64ExceedingSize_Throws()
    {
        var field = SizedField(2);
        var row = NewRow();
        var base64 = Convert.ToBase64String(new byte[10]);
        using var reader = new Newtonsoft.Json.JsonTextReader(new System.IO.StringReader("\"" + base64 + "\""));
        reader.Read();
        Assert.Throws<Newtonsoft.Json.JsonSerializationException>(() =>
            field.ValueFromJson(reader, row, Newtonsoft.Json.JsonSerializer.CreateDefault()));
        Assert.Null(field[row]);
    }

    [Fact]
    public void ValueFromJson_Stj_Base64ExceedingSize_Throws()
    {
        var field = SizedField(2);
        var row = NewRow();
        var base64 = Convert.ToBase64String(new byte[10]);
        var bytes = Encoding.UTF8.GetBytes("\"" + base64 + "\"");
        var ex = Record.Exception(() =>
        {
            var reader = new Utf8JsonReader(bytes);
            reader.Read();
            field.ValueFromJson(ref reader, row, new JsonSerializerOptions());
        });
        Assert.IsType<JsonException>(ex);
        Assert.Null(field[row]);
    }

    [Fact]
    public void ValueFromJson_Newtonsoft_Base64WithWhitespaceWithinSize_Parses()
    {
        var field = SizedField(2);
        var row = NewRow();
        using var reader = new Newtonsoft.Json.JsonTextReader(new System.IO.StringReader("\"AQ I=\""));
        reader.Read();
        field.ValueFromJson(reader, row, Newtonsoft.Json.JsonSerializer.CreateDefault());
        Assert.Equal(new byte[] { 1, 2 }, ((System.IO.MemoryStream)field[row]).ToArray());
    }

    [Fact]
    public void ValueFromJson_Stj_Base64WithWhitespaceWithinSize_Parses()
    {
        var field = SizedField(2);
        var row = NewRow();
        var bytes = Encoding.UTF8.GetBytes("\"AQ I=\"");
        var reader = new Utf8JsonReader(bytes);
        reader.Read();
        field.ValueFromJson(ref reader, row, new JsonSerializerOptions());
        Assert.Equal(new byte[] { 1, 2 }, ((System.IO.MemoryStream)field[row]).ToArray());
    }

    [Fact]
    public void ValueFromJson_UnboundedSize_LargeBase64_Parses()
    {
        var row = NewRow();
        var field = AllFieldsRow.Fields.AStream;
        var value = new byte[1000];
        var base64 = Convert.ToBase64String(value);
        using var reader = new Newtonsoft.Json.JsonTextReader(new System.IO.StringReader("\"" + base64 + "\""));
        reader.Read();
        field.ValueFromJson(reader, row, Newtonsoft.Json.JsonSerializer.CreateDefault());
        Assert.Equal(value, ((System.IO.MemoryStream)field[row]).ToArray());
    }
}
