using System.Net;
using System.Net.Sockets;

namespace Serenity.Extensions;

/// <summary>
/// Gets the key that the attempts of a client are counted under, from its address.
/// </summary>
internal static class ClientAddressKey
{
    /// <summary>
    /// Gets the key of an address. An IPv6 client usually has a whole /64 network, so its addresses have the same key.
    /// </summary>
    /// <param name="address">The address, or null when it is not known, e.g. there is no request.</param>
    public static string Get(IPAddress? address)
    {
        if (address is null)
            return "unknown";

        if (address.IsIPv4MappedToIPv6)
            return address.MapToIPv4().ToString();

        if (address.AddressFamily != AddressFamily.InterNetworkV6)
            return address.ToString();

        var bytes = address.GetAddressBytes();
        Array.Clear(bytes, 8, 8);
        return new IPAddress(bytes) + "/64";
    }
}
