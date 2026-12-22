namespace Serene.Administration;

public class UserHelperTests
{
    [Theory]
    [InlineData("nancy", true)]
    [InlineData("n", true)]
    [InlineData("Nancy.D-1_x@example.test", true)]
    [InlineData("nancy!", false)]
    [InlineData("n<", false)]
    [InlineData("na ncy", false)]
    [InlineData("nancy ", false)]
    [InlineData("1nancy", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void Every_Character_Of_A_Username_Is_Checked(string? username, bool expected)
    {
        Assert.Equal(expected, UserHelper.IsValidUsername(username!));
    }
}
