/*
 * Guard for URLs that come from RSS feeds / discovered articles
 * before the backend fetches them server-side or the UI links to
 * them. Only public http(s) URLs are allowed: this blocks
 * javascript:/data: links and obvious SSRF targets (localhost,
 * private/link-local IP literals, cloud metadata hostnames).
 *
 * Note: this is a literal-host check, not DNS resolution, so a
 * public hostname that resolves to a private address (rebinding)
 * is out of scope for this local-first app.
 */
export function isSafePublicUrl(raw: string): boolean {

  let url: URL;

  try {

    url = new URL(raw);

  } catch {

    return false;
  }

  if (
    url.protocol !== "http:" &&
    url.protocol !== "https:"
  ) {

    return false;
  }

  const host = url.hostname.toLowerCase();

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {

    return false;
  }

  // IPv6 literals: loopback, link-local, unique-local.
  if (
    host.startsWith("[") ||
    host.includes(":")
  ) {

    const bare = host.replace(/^\[|\]$/g, "");

    if (
      bare === "::1" ||
      bare.startsWith("fe80:") ||
      bare.startsWith("fc") ||
      bare.startsWith("fd")
    ) {

      return false;
    }

    return true;
  }

  const ipv4 = host.match(
    /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/
  );

  if (ipv4) {

    const [a, b] = [
      Number(ipv4[1]),
      Number(ipv4[2]),
    ];

    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {

      return false;
    }
  }

  return true;
}
