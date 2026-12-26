import {
  handleNotice,
  noticeTokenMatches,
  playConfig,
  playDeps,
} from "@/auth/google-play";

/**
 * Google Play's Real-time developer notifications, pushed by Pub/Sub
 * (D311). The push URL carries a secret token; even so, a notice only
 * makes us read the purchase again from Google (auth/google-play.ts).
 */
export async function POST(request: Request) {
  const config = playConfig();
  const deps = config ? playDeps(config) : null;
  if (!config || !deps) return reply(404, "google play is off");
  if (
    !noticeTokenMatches(config, new URL(request.url).searchParams.get("token"))
  ) {
    return reply(401, "bad token");
  }
  const raw = await request.text();
  if (raw.length > 64_000) return reply(413, "too large");
  const { status, body } = await handleNotice(deps, config, raw, new Date());
  return reply(status, body);
}

function reply(status: number, body: string) {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain", "cache-control": "no-store" },
  });
}
