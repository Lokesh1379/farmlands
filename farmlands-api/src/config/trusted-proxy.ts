import { normalizeIP } from "@fastify/rate-limit";

// Trust exactly one explicitly configured, immediate reverse proxy. Never trust
// arbitrary X-Forwarded-For headers or a hop count without an address check.
// The operator must ensure the proxy replaces client-supplied forwarding headers.
export function trustedProxy(address: string): false | ((peer: string, hop: number) => boolean) {
  if (!address) return false;
  const expected = normalizeIP(address, 128);
  return (peer, hop) => hop === 0 && normalizeIP(peer, 128) === expected;
}
