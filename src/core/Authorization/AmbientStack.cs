namespace Serenity.Web;

/// <summary>
/// A stack whose items apply to the current request, or to the current asynchronous flow when there is no request.
/// Its nodes never change, so a flow that adds an item has it for itself and for the flows it starts afterwards, while
/// the flows that run at the same time keep the items they had.
/// </summary>
/// <typeparam name="T">The type of the items.</typeparam>
/// <param name="requestContext">The accessor of the items of the request.</param>
/// <param name="itemsKey">The key of the stack in the items of the request.</param>
internal sealed class AmbientStack<T>(IHttpContextItemsAccessor? requestContext, string itemsKey)
{
    private sealed class Node(T value, Node? previous)
    {
        public T Value { get; } = value;
        public Node? Previous { get; } = previous;
    }

    private readonly AsyncLocal<Node?> flowTop = new();

    /// <summary>
    /// Gets the item at the top.
    /// </summary>
    /// <param name="value">The item.</param>
    /// <returns>False when the stack is empty.</returns>
    public bool TryPeek(out T value)
    {
        Node? top;
        if (requestContext?.Items is { } items)
        {
            lock (items)
                top = GetTop(items);
        }
        else
            top = flowTop.Value;

        value = top is null ? default! : top.Value;
        return top is not null;
    }

    /// <summary>
    /// Adds an item.
    /// </summary>
    /// <param name="value">The item.</param>
    public void Push(T value)
    {
        Push((_, _) => value);
    }

    /// <summary>
    /// Adds an item that depends on the one at the top.
    /// </summary>
    /// <param name="getValue">Gets the item, from whether there is one at the top, and the one at the top.</param>
    public void Push(Func<bool, T, T> getValue)
    {
        Node add(Node? top) => new(getValue(top is not null, top is null ? default! : top.Value), top);

        if (requestContext?.Items is { } items)
        {
            lock (items)
                items[itemsKey] = add(GetTop(items));
        }
        else
            flowTop.Value = add(flowTop.Value);
    }

    /// <summary>
    /// Removes the item at the top.
    /// </summary>
    /// <returns>False when the stack is empty.</returns>
    public bool TryPop()
    {
        if (requestContext?.Items is { } items)
        {
            lock (items)
            {
                if (GetTop(items) is not { } top)
                    return false;

                items[itemsKey] = top.Previous;
                return true;
            }
        }

        if (flowTop.Value is not { } flow)
            return false;

        flowTop.Value = flow.Previous;
        return true;
    }

    private Node? GetTop(IDictionary<object, object?> items)
    {
        return items.TryGetValue(itemsKey, out var top) ? top as Node : null;
    }
}
