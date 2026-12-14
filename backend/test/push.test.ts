import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { test } from "node:test";
import {
  FcmSender,
  isPushToken,
  PUSH_READY,
  readServiceAccount,
  type PushResult,
} from "../src/push.ts";

// "Your Recap is ready" (build 9). No network: FCM and Google sign in are fakes.

const NOW = Date.UTC(2026, 11, 14, 20, 0, 0);
const TOKEN =
  "fcmTokenOfThePhone_abc123:APA91bH-xyz_0123456789abcdefghijklmnop";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const ACCOUNT = JSON.stringify({
  type: "service_account",
  project_id: "urrfolio-recap",
  client_email: "firebase-adminsdk@urrfolio-recap.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  token_uri: "https://oauth2.googleapis.com/token",
});

function fakeGoogle(answer: (url: string) => Response | Promise<Response>) {
  const calls: {
    url: string;
    body: string;
    headers: Record<string, string>;
  }[] = [];
  const fetchFn = (async (url: string | URL, init?: RequestInit) => {
    calls.push({
      url: String(url),
      body: String(init?.body ?? ""),
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    return answer(String(url));
  }) as typeof fetch;
  return { calls, fetchFn };
}

const signIn = () =>
  Response.json({ access_token: "access-1", expires_in: 3600 });

test("a push token is letters, digits and - _ : . of a sane length, nothing else", () => {
  assert.equal(isPushToken(TOKEN), true);
  for (const bad of [
    undefined,
    null,
    42,
    "",
    "short",
    "a".repeat(513),
    `${TOKEN} `,
    `${TOKEN}<script>`,
    { token: TOKEN },
  ])
    assert.equal(isPushToken(bad), false);
});

test("the service account is read without showing any of it, and only for Google", () => {
  assert.equal(readServiceAccount(ACCOUNT).projectId, "urrfolio-recap");
  for (const text of [
    "not json",
    "{}",
    JSON.stringify({
      ...JSON.parse(ACCOUNT),
      token_uri: "https://evil.example/token",
    }),
  ]) {
    assert.throws(
      () => readServiceAccount(text),
      (error: Error) =>
        !error.message.includes("PRIVATE") && !error.message.includes("evil"),
    );
  }
});

test("FCM: a signed sign in, then one message with only the words and the job id", async () => {
  const google = fakeGoogle((url) =>
    url.includes("oauth2")
      ? signIn()
      : Response.json({ name: "projects/x/messages/1" }),
  );
  const sender = new FcmSender({
    serviceAccount: ACCOUNT,
    fetchFn: google.fetchFn,
    now: () => NOW,
  });
  assert.equal(await sender.send(TOKEN, PUSH_READY, "job-1"), "sent");
  assert.equal(await sender.send(TOKEN, PUSH_READY, "job-2"), "sent");
  // One sign in for both: the access token is kept.
  assert.equal(
    google.calls.filter((call) => call.url.includes("oauth2")).length,
    1,
  );
  const assertion = new URLSearchParams(google.calls[0].body).get("assertion")!;
  const [head, claims, signature] = assertion.split(".");
  assert.ok(
    createVerify("RSA-SHA256")
      .update(`${head}.${claims}`)
      .verify(publicKey, signature, "base64url"),
  );
  assert.equal(
    JSON.parse(Buffer.from(claims, "base64url").toString()).scope,
    "https://www.googleapis.com/auth/firebase.messaging",
  );
  const send = google.calls[1];
  assert.equal(
    send.url,
    "https://fcm.googleapis.com/v1/projects/urrfolio-recap/messages:send",
  );
  assert.equal(send.headers.authorization, "Bearer access-1");
  assert.deepEqual(JSON.parse(send.body), {
    message: {
      token: TOKEN,
      notification: {
        title: "Your 2026 Recap is ready",
        body: "Mittens sniffed through every trade.",
      },
      data: { jobId: "job-1" },
      android: { priority: "high", notification: { channel_id: "recap" } },
    },
  });
});

test("FCM: a token of a removed app is gone, every other trouble is failed, nothing throws", async () => {
  const answers: Record<string, () => Response | Promise<Response>> = {
    gone: () =>
      new Response('{"error":{"status":"NOT_FOUND"}}', { status: 404 }),
    down: () => new Response("", { status: 503 }),
    throws: () => Promise.reject(new Error("network")),
  };
  const results: PushResult[] = [];
  for (const answer of Object.values(answers)) {
    const google = fakeGoogle((url) =>
      url.includes("oauth2") ? signIn() : answer(),
    );
    results.push(
      await new FcmSender({
        serviceAccount: ACCOUNT,
        fetchFn: google.fetchFn,
        now: () => NOW,
      }).send(TOKEN, PUSH_READY, "job"),
    );
  }
  const refused = fakeGoogle(() => new Response("", { status: 400 }));
  results.push(
    await new FcmSender({
      serviceAccount: ACCOUNT,
      fetchFn: refused.fetchFn,
      now: () => NOW,
    }).send(TOKEN, PUSH_READY, "job"),
  );
  assert.deepEqual(results, ["gone", "failed", "failed", "failed"]);
});
