using Microsoft.AspNetCore.Mvc.ApplicationParts;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using System.IO;
using System.Reflection;

namespace Serenity.Extensions;

/// <summary>
/// Tests the routes and the options. The uploads are tested with the page of the template.
/// </summary>
public class FilePageBaseTests
{
    public class CustomFilePage(IUploadProcessor uploadProcessor)
        : FilePageBase(new MockUploadStorage(), uploadProcessor, new MockPermissions(_ => true), Options.Create(new UploadSettings()), new MockTextLocalizer())
    {
        // an action that is overridden keeps its route
        public override ActionResult TemporaryUpload() => base.TemporaryUpload();

        protected override IUploadOptions GetUploadOptions(string? uploadIntent)
        {
            var options = (UploadOptions)base.GetUploadOptions(uploadIntent);
            if (uploadIntent == "big")
                options.ThumbWidth = 500;
            return options;
        }
    }

    private sealed class RecordingUploadProcessor : IUploadProcessor
    {
        public List<int> Widths { get; } = [];

        public ProcessedUploadInfo Process(Stream fileContent, string filename, IUploadOptions options)
        {
            Widths.Add(((UploadOptions)options).ThumbWidth);
            return new ProcessedUploadInfo { TemporaryFile = "temporary/test.txt" };
        }
    }

    private sealed class PartTypes(params Type[] types) : ApplicationPart, IApplicationPartTypeProvider
    {
        public override string Name => "Test";
        public IEnumerable<TypeInfo> Types => types.Select(x => x.GetTypeInfo());
    }

    private sealed class NestedControllerFeatureProvider : ControllerFeatureProvider
    {
        // the pages of the tests are nested classes, which are not controllers by default
        protected override bool IsController(TypeInfo typeInfo) => typeInfo is { IsNestedPublic: true, IsAbstract: false } || base.IsController(typeInfo);
    }

    [Fact]
    public void Only_The_Derived_Page_Has_The_Routes_And_Each_Of_Them_Once()
    {
        var collection = new ServiceCollection().AddLogging();
        collection.AddControllers().ConfigureApplicationPartManager(manager =>
        {
            manager.ApplicationParts.Clear();
            manager.ApplicationParts.Add(new PartTypes(typeof(FilePageBase), typeof(CustomFilePage)));
            manager.FeatureProviders.Add(new NestedControllerFeatureProvider());
        });
        using var services = collection.BuildServiceProvider();
        var actions = services.GetRequiredService<IActionDescriptorCollectionProvider>().ActionDescriptors.Items;

        Assert.Equal(["File/TemporaryUpload", "File/TemporaryUploadCK", "upload/{*pathInfo}"],
            actions.Select(x => x.AttributeRouteInfo?.Template).Order(StringComparer.Ordinal));
        Assert.All(actions, x => Assert.Equal(typeof(CustomFilePage), ((ControllerActionDescriptor)x).ControllerTypeInfo));
    }

    [Fact]
    public void The_Options_Can_Depend_On_The_Upload_Intent()
    {
        var processor = new RecordingUploadProcessor();
        foreach (var query in new[] { "", "?uploadIntent=big" })
        {
            var context = new DefaultHttpContext();
            context.Request.QueryString = new QueryString(query);
            context.Request.Form = new FormCollection([], new FormFileCollection
            {
                new FormFile(new MemoryStream([1]), 0, 1, "file", "test.txt")
            });
            new CustomFilePage(processor) { ControllerContext = new ControllerContext { HttpContext = context } }.TemporaryUploadCK();
        }

        Assert.Equal([160, 500], processor.Widths);
    }
}
