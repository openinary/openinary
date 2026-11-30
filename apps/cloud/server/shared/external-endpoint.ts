// The container refuses to connect to an external bucket whose host name
// resolves to a private address: core's checkEndpoint only sees the name, so a
// public name pointed at an internal IP gets through it.

/** False for loopback, private, link-local, CGNAT, multicast and reserved addresses. */
export function isPublicAddress(address: string): boolean {
  const ip = address.toLowerCase();
  if (ip.includes(":")) {
    if (ip.startsWith("::ffff:")) return isPublicAddress(ip.slice(7));
    return !(
      ip === "::" ||
      ip === "::1" ||
      /^f[cd]/.test(ip) || // unique local
      /^fe[89ab]/.test(ip) || // link-local
      ip.startsWith("ff") // multicast
    );
  }
  const [a, b] = ip.split(".").map(Number);
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}
