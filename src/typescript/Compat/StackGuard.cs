using System.Runtime.CompilerServices;

namespace Serenity.TypeScript;

/// <summary>
/// Checks that there is enough space on the stack.
/// </summary>
internal static class StackGuard
{
#if NETSTANDARD2_0
    // RuntimeHelpers of CompatIndexRange hides the one of the runtime here, so its method is called with a delegate
    private static readonly Action ensureSufficientExecutionStack =
        (Action?)typeof(object).Assembly.GetType("System.Runtime.CompilerServices.RuntimeHelpers")?
            .GetMethod("EnsureSufficientExecutionStack", Type.EmptyTypes)?
            .CreateDelegate(typeof(Action)) ?? (() => { });

    /// <summary>
    /// Throws an exception when the stack is almost full. A stack overflow would end the process.
    /// </summary>
    public static void EnsureSufficientExecutionStack() => ensureSufficientExecutionStack();
#else
    /// <summary>
    /// Throws an exception when the stack is almost full. A stack overflow would end the process.
    /// </summary>
    public static void EnsureSufficientExecutionStack() => RuntimeHelpers.EnsureSufficientExecutionStack();
#endif
}
