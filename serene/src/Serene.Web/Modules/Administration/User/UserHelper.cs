using Serenity.Web.Providers;
using System.Data;
using MyRow = Serene.Administration.UserRow;

namespace Serene.Administration;

public static class UserHelper
{
    private static MyRow.RowFields Fld { get { return MyRow.Fields; } }

    public static void CheckPublicDemo(this IOptions<EnvironmentSettings> environmentSettings, int? userID)
    {
        if (userID == 1 && environmentSettings.Value.IsPublicDemo)
            throw new ValidationError("Sorry, but no changes " +
                "are allowed in public demo on ADMIN user!");
    }

    public static string ValidateDisplayName(string displayName, ITextLocalizer localizer)
    {
        return displayName.TrimToNull() ?? throw DataValidation.RequiredError(Fld.DisplayName, localizer);
    }

    [Obsolete("Use IPasswordHashService, whose hashes are much harder to guess the passwords from")]
    public static string CalculateHash(string password, string salt)
    {
        return SiteMembershipProvider.ComputeSHA512(password + salt);
    }

    [Obsolete("Use IPasswordHashService, whose hashes are much harder to guess the passwords from")]
    public static string GenerateHash(string password, ref string? salt)
    {
        salt ??= Serenity.IO.TemporaryFileHelper.RandomFileCode()[..5];
        return CalculateHash(password, salt);
    }

    public static Task<MyRow?> GetUserAsync(IDbConnection connection, BaseCriteria filter,
        CancellationToken cancellationToken = default)
    {
        return connection.TryFirstAsync<MyRow>(query => query
            .Select(
                Fld.UserId,
                Fld.Username,
                Fld.DisplayName,
                Fld.PasswordHash,
                Fld.PasswordSalt,
                Fld.IsActive)
            .Where(filter), cancellationToken);
    }

    public static bool IsInvariantLetter(char c)
    {
        return (c >= 'A' && c <= 'Z') ||
            (c >= 'a' && c <= 'z');
    }

    public static bool IsDigit(char c)
    {
        return (c >= '0' && c <= '9');
    }

    public static bool IsValidEmailChar(char c)
    {
        return IsInvariantLetter(c) ||
            IsDigit(c) ||
            c == '.' ||
            c == '-' ||
            c == '_' ||
            c == '@';
    }

    public static bool IsValidUsername(string name)
    {
        if (string.IsNullOrEmpty(name))
            return false;

        var c = name[0];
        if (!IsInvariantLetter(c))
            return false;

        for (var i = 1; i < name.Length; i++)
        {
            c = name[i];
            if (!IsValidEmailChar(c))
                return false;
        }

        return true;
    }
}