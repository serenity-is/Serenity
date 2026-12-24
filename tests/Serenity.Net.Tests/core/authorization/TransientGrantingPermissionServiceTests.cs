using System.Threading;

namespace Serenity.Web;

public class TransientGrantingPermissionServiceTests
{
    private static MockPermissions Allowed(params string[] allowed)
    {
        var set = new HashSet<string>(allowed, StringComparer.Ordinal);
        return new MockPermissions(p => set.Contains(p));
    }

    [Fact]
    public void HasPermission_ReturnsFalse_WhenPermissionIsNullOrEmpty()
    {
        var service = new TransientGrantingPermissionService(Allowed("A"));
        Assert.False(service.HasPermission(null));
        Assert.False(service.HasPermission(""));
        Assert.False(service.HasPermission(" "));
    }

    [Fact]
    public void HasPermission_DelegatesToUnderlyingService_WhenNoGrantIsActive()
    {
        var service = new TransientGrantingPermissionService(Allowed("A", "B"));
        Assert.True(service.HasPermission("A"));
        Assert.True(service.HasPermission("B"));
        Assert.False(service.HasPermission("C"));
    }

    [Fact]
    public void HasPermission_ReturnsFalse_WhenNoServiceAndNoGrantIsActive()
    {
        var service = new TransientGrantingPermissionService();
        Assert.False(service.HasPermission("A"));
    }

    [Fact]
    public void HasPermission_ReturnsFalse_For_Deny_Even_WhenGrantAllIsActive()
    {
        var service = new TransientGrantingPermissionService(Allowed());
        service.GrantAll();
        Assert.True(service.HasPermission("Whatever"));
        Assert.False(service.HasPermission(SpecialPermissionKeys.Deny));
        Assert.False(service.HasPermission("deny"));
    }

    [Fact]
    public void HasPermission_ReturnsFalse_For_Deny_WhenExplicitlyGranted()
    {
        var service = new TransientGrantingPermissionService(Allowed());
        service.Grant(SpecialPermissionKeys.Deny);
        Assert.False(service.HasPermission(SpecialPermissionKeys.Deny));
    }

    [Fact]
    public void HasPermission_ReturnsFalse_For_Deny_WhenUnderlyingAllowsEverything()
    {
        var service = new TransientGrantingPermissionService(new MockPermissions(_ => true));
        Assert.False(service.HasPermission(SpecialPermissionKeys.Deny));
    }

    [Fact]
    public void Grant_PermitsGrantedPermissions_UntilUndone()
    {
        var service = new TransientGrantingPermissionService(Allowed("A"));
        service.Grant("B", "C");
        Assert.True(service.HasPermission("B"));
        Assert.True(service.HasPermission("C"));
        Assert.True(service.HasPermission("A"));

        service.UndoGrant();
        Assert.False(service.HasPermission("B"));
        Assert.False(service.HasPermission("C"));
        Assert.True(service.HasPermission("A"));
    }

    [Fact]
    public void Grant_ThrowsArgumentNullException_WhenPermissionsNullOrEmpty()
    {
        var service = new TransientGrantingPermissionService(Allowed());
        Assert.Throws<ArgumentNullException>(() => service.Grant(null));
        Assert.Throws<ArgumentNullException>(() => service.Grant());
        Assert.Throws<ArgumentNullException>(() => service.Grant([]));
    }

    [Fact]
    public void NestedGrants_MergePermissionsIntoSet()
    {
        var service = new TransientGrantingPermissionService(Allowed());
        service.Grant("A");
        service.Grant("B");
        Assert.True(service.HasPermission("A"));
        Assert.True(service.HasPermission("B"));
        Assert.False(service.HasPermission("C"));

        service.UndoGrant();
        Assert.True(service.HasPermission("A"));
        Assert.False(service.HasPermission("B"));
    }

    [Fact]
    public void GrantAll_GrantsEverything_UntilUndone()
    {
        var service = new TransientGrantingPermissionService(Allowed());
        service.GrantAll();
        Assert.True(service.HasPermission("Whatever"));
        Assert.True(service.IsAllGranted());

        service.UndoGrant();
        Assert.False(service.HasPermission("Whatever"));
        Assert.False(service.IsAllGranted());
    }

    [Fact]
    public void GrantAfterGrantAll_KeepsAllPermissionsGranted()
    {
        var service = new TransientGrantingPermissionService(Allowed());
        service.GrantAll();
        service.Grant("A");
        Assert.True(service.HasPermission("Anything"));
        Assert.True(service.IsAllGranted());
    }

    [Fact]
    public void GrantAllOnTopOfGrant_ThenUndo_RestoresPreviousSet()
    {
        var service = new TransientGrantingPermissionService(Allowed());
        service.Grant("A");
        service.GrantAll();
        Assert.True(service.HasPermission("Z"));

        service.UndoGrant();
        Assert.True(service.HasPermission("A"));
        Assert.False(service.HasPermission("Z"));
    }

    [Fact]
    public void UndoGrant_ThrowsInvalidOperationException_WhenStackIsEmpty()
    {
        var service = new TransientGrantingPermissionService(Allowed());
        Assert.Throws<InvalidOperationException>(() => service.UndoGrant());
    }

    [Fact]
    public void IsAllGranted_ReturnsFalse_ByDefault()
    {
        var service = new TransientGrantingPermissionService(Allowed());
        Assert.False(service.IsAllGranted());
    }

    [Fact]
    public void GetGranted_ReturnsCurrentGrantedSet()
    {
        var service = new TransientGrantingPermissionService(Allowed());
        Assert.Empty(service.GetGranted());

        service.Grant("A", "B");
        var granted = service.GetGranted().ToList();
        Assert.Equal(2, granted.Count);
        Assert.Contains("A", granted);
        Assert.Contains("B", granted);

        service.UndoGrant();
        Assert.Empty(service.GetGranted());
    }

    [Fact]
    public void GetGranted_ReturnsEmpty_WhenGrantAllIsActive()
    {
        var service = new TransientGrantingPermissionService(Allowed());
        service.GrantAll();
        Assert.Empty(service.GetGranted());
    }

    [Fact]
    public void UsesRequestContextItems_WhenRequestContextIsProvided()
    {
        var items = new MockHttpContextItemsAccessor();
        var service = new TransientGrantingPermissionService(Allowed(), items);

        Assert.False(service.HasPermission("A"));
        service.Grant("A");
        Assert.True(service.HasPermission("A"));
        Assert.True(items.Items.ContainsKey("GrantingStack"));
        service.UndoGrant();
        Assert.False(service.HasPermission("A"));
    }

    [Fact]
    public void InstancesSharingRequestContext_ShareTheGrantingStack()
    {
        var items = new MockHttpContextItemsAccessor();
        var service1 = new TransientGrantingPermissionService(Allowed(), items);
        var service2 = new TransientGrantingPermissionService(Allowed("A"), items);

        service1.Grant("B");
        Assert.True(service2.HasPermission("B"));
        Assert.True(service1.HasPermission("B"));

        service2.UndoGrant();
        Assert.False(service1.HasPermission("B"));
    }

    [Fact]
    public async Task Grants_ApplyOnlyToTheTaskThatMadeThem_AndTheOnesItStarts()
    {
        var service = new TransientGrantingPermissionService(Allowed());
        service.Grant("Shared");

        var granted = new TaskCompletionSource();
        var isChecked = new TaskCompletionSource();
        var first = Task.Run(async () =>
        {
            service.GrantAll();
            granted.SetResult();
            await isChecked.Task;
            Assert.True(await Task.Run(() => service.HasPermission("Other")));
            service.UndoGrant();
            Assert.False(service.HasPermission("Other"));
        }, TestContext.Current.CancellationToken);

        await granted.Task;
        try
        {
            Assert.False(await Task.Run(() => service.HasPermission("Other"), TestContext.Current.CancellationToken));
            Assert.False(service.HasPermission("Other"));
            Assert.False(service.IsAllGranted());
        }
        finally
        {
            isChecked.SetResult();
        }

        await first;
        Assert.True(service.HasPermission("Shared"));
    }

    [Fact]
    public void HasPermission_DoesNotWaitForACheckOfTheUnderlyingService()
    {
        TransientGrantingPermissionService service = null!;
        // one that grants while it checks, and the grant of another thread meanwhile
        service = new TransientGrantingPermissionService(new MockPermissions(permission =>
        {
            service.Grant("Inner");
            try
            {
                var thread = new Thread(() => { service.Grant("X"); service.UndoGrant(); }) { IsBackground = true };
                thread.Start();
                return thread.Join(TimeSpan.FromSeconds(30));
            }
            finally
            {
                service.UndoGrant();
            }
        }));

        Assert.True(service.HasPermission("Slow"));
        Assert.Empty(service.GetGranted());
    }
}
