// What an external bucket's endpoint may be. Our Worker and container connect
// to it with customer-supplied input, so it must not reach anything of ours:
// https only, a public DNS name (no IP literal, no single-label or internal
// name), no credentials, path or query. The container also refuses to connect
// when the name resolves to a private address (see isPublicAddress), which
// covers a public name pointed at an internal IP.

const INTERNAL_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".intranet",
  ".lan",
  ".home",
  ".corp",
  ".private",
  ".arpa",
];

/** The endpoint normalised (origin only), or why it is refused. */
export function checkEndpoint(raw: string): { endpoint: string } | { error: string } {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { error: "The endpoint must be a URL" };
  }
  if (url.protocol !== "https:") return { error: "The endpoint must use https" };
  if (url.username || url.password || (url.pathname !== "/" && url.pathname !== "") || url.search || url.hash) {
    return { error: "The endpoint is a host only, like https://s3.example.com" };
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const isIp = /^[\d.]+$/.test(host) || host.startsWith("[");
  if (
    isIp ||
    !host.includes(".") ||
    host === "localhost" ||
    INTERNAL_SUFFIXES.some((suffix) => host.endsWith(suffix))
  ) {
    return { error: "The endpoint must be a public host name" };
  }
  return { endpoint: url.origin };
}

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
