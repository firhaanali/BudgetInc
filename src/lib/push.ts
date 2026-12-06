import "server-only";
import webpush from "web-push";
import { sql } from "./db";

export type PushPayload = { title: string; body: string; url?: string };

function configured() {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  // The subject identifies the sender to Apple/Google push services; the site URL avoids sharing an email address.
  // Vercel sets VERCEL_PROJECT_PRODUCTION_URL to the production domain.
  webpush.setVapidDetails(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "localhost"}`, pub, priv);
  return true;
}

/** Sends to every subscribed device and drops subscriptions the push service says are gone. */
export async function sendToAll(payload: PushPayload) {
  if (!configured()) return 0;
  const subs = await sql<{ endpoint: string; p256dh: string; auth: string }[]>`select endpoint, p256dh, auth from push_subscriptions`;
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 12 });
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await sql`delete from push_subscriptions where endpoint = ${s.endpoint}`;
        else console.error("push failed", status, err);
      }
    }),
  );
  return sent;
}

/** Sends a reminder only the first time its key is seen. */
export async function notifyOnce(key: string, payload: PushPayload) {
  const [fresh] = await sql`insert into notification_log (key) values (${key}) on conflict do nothing returning key`;
  if (fresh) await sendToAll(payload);
}
