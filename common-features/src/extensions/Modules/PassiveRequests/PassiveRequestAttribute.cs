namespace Serenity.Extensions;

/// <summary>
/// Marks an action that the pages call by themselves, e.g. to check for something new every minute, so a call of it is
/// not a sign that the user is there: it doesn't extend the sign-in cookie, and it doesn't change when the session was last
/// used. An open page would otherwise keep the user signed in forever.
/// </summary>
[AttributeUsage(AttributeTargets.Method | AttributeTargets.Class)]
public sealed class PassiveRequestAttribute : Attribute
{
}
