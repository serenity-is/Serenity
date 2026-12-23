namespace Serene;

[Serializable]
public class UserDefinition : IPasswordUserDefinition, IHasPassword, IHasPasswordChangeRequired
{
    public string Id { get { return UserId.ToInvariant(); } }
    public string DisplayName { get => field ?? Username; set; }
    public string? Email { get; set; }
    public string? UserImage { get; set; }
    public required short IsActive { get; set; }
    public required int UserId { get; set; }
    public required string Username { get; set; }
    public string? PasswordHash { get; set; }
    public string? PasswordSalt { get; set; }
    public string? Source { get; set; }
    public DateTime? UpdateDate { get; set; }
    public DateTime? LastDirectoryUpdate { get; set; }
    public bool HasPassword => PasswordSalt != "unassigned";
    public bool PasswordChangeRequired { get => field || HasDefaultPassword?.Value == true; set; }
    /// <summary>
    /// Whether the user must change the password as it is the default one. It is only checked when it is asked for, which is
    /// for the user who is signed in, as checking a password takes a while on purpose.
    /// </summary>
    internal Lazy<bool>? HasDefaultPassword { get; set; }
}