import { isIP } from 'node:net';

/**
 * Who is allowed to ask.
 *
 * Tater has no accounts and no auth, which is defensible for something you run
 * on your own machine — right up until something else can reach it. Two things
 * can: a page you happen to have open in another tab, and another device on
 * the same network. The connector routes spawn coding agents that edit real
 * files, so both have to be turned away.
 *
 * A browser attaches `Origin` to exactly the requests that carry the first
 * risk: cross-site form posts, and `fetch` with a content type simple enough to
 * skip the preflight. So a request that names an origin has to name ours.
 *
 * A request with no origin is not a browser — curl, a test, a native client.
 * That is fine from this machine, where whoever sends it could run the agent
 * themselves. From anywhere else it is a stranger on the wifi, and is refused.
 */
export function sameOrigin(req, { allowedHosts = [] } = {}) {
  const host = hostOf(req);
  if (!allowedHost(host, allowedHosts)) return false;

  const origin = req.headers?.origin;
  if (!origin) return fromThisMachine(req);

  try {
    return new URL(origin).host === host;
  } catch {
    /** `null`, and anything else that isn't a URL, is not this one. */
    return false;
  }
}

/**
 * HTTP/2 has no `Host` header — the authority is a pseudo-header, and Node's
 * compatibility layer does not synthesise one. Vite serves TLS over HTTP/2,
 * which is what `npm run dev:lan` does, so without this every state-changing
 * request over HTTPS is refused as though it came from somewhere else.
 */
export function hostOf(req) {
  return req.headers?.host ?? req.headers?.[':authority'] ?? req.authority;
}

/**
 * The name the request was sent to. DNS rebinding points a name the attacker
 * owns at 127.0.0.1, after which their page is "same origin" with this server
 * and the origin check above waves it through. The name is the giveaway: this
 * server is only ever reached as localhost or by its address, so anything else
 * has to be named in ALLOWED_HOSTS.
 */
export function allowedHost(host, allowedHosts = []) {
  if (!host) return false;

  let name;
  try {
    name = new URL(`http://${host}`).hostname.toLowerCase();
  } catch {
    return false;
  }
  name = name.replace(/^\[(.*)\]$/, '$1');

  if (name === 'localhost' || name.endsWith('.localhost')) return true;
  if (isIP(name)) return true;
  return allowedHosts.some((allowed) => allowed.toLowerCase() === name);
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** Whether the request came from this machine, over either protocol version. */
export function fromThisMachine(req) {
  const address = req.socket?.remoteAddress ?? req.stream?.session?.socket?.remoteAddress;
  return LOOPBACK.has(address);
}
