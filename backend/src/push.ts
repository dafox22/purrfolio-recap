// "Your Recap is ready": one push notification when a recap the phone waited for is done
// (build 9, Foxy, 14 Dec). Only that one: no reminders. Sent through Firebase Cloud Messaging
// (HTTP v1) with the service account in FCM_SERVICE_ACCOUNT. Without it push is off and
// everything else works as before.
//
// The push token of a phone is personal data. It is kept only with the recap it waits for, in
// the shared cache for at most PUSH_KEEP_MS, and taken out in one step when the notification
// goes (RecapJobs). It is never logged. A notification carries the words below and the job id,
// never an address, an amount or a name; the app reads the recap itself, signed in, as always.

import { createSign } from "node:crypto";

// A token waits this long for its recap. A recap that waits for 00:00 UTC is done within a day.
export const PUSH_KEEP_MS = 24 * 60 * 60 * 1000;
// FCM and Google sign in get this long each: a slow answer never holds a recap up for long.
export const PUSH_TIMEOUT_MS = 5000;
// An FCM token is about 160 characters of letters, digits, '-', '_' and ':'.
const TOKEN_PATTERN = /^[A-Za-z0-9_:.-]{20,512}$/;

export function isPushToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_PATTERN.test(value);
}

export interface PushMessage {
  title: string;
  body: string;
}

// The words, in Mittens' voice, never about prices or advice.
export const PUSH_READY: PushMessage = {
  title: "Your 2026 Recap is ready",
  body: "Mittens sniffed through every trade.",
};
// Done, but no story to tell (not enough data, or a bot): the app says why.
export const PUSH_DONE: PushMessage = {
  title: "Mittens is done",
  body: "Open Purrfolio Recap to see what Mittens found.",
};

// sent: FCM took it. gone: the token is no longer valid (the app was removed). failed: anything else.
export type PushResult = "sent" | "gone" | "failed";

export interface PushSender {
  send(token: string, message: PushMessage, jobId: string): Promise<PushResult>;
}

interface ServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
  tokenUri: string;
}

// Reads the service account JSON. Throws a short text without any of its values.
export function readServiceAccount(text: string): ServiceAccount {
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("not JSON");
  }
  const account = {
    projectId: parsed?.project_id,
    clientEmail: parsed?.client_email,
    privateKey: parsed?.private_key,
    tokenUri: parsed?.token_uri ?? "https://oauth2.googleapis.com/token",
  };
  if (
    ![
      account.projectId,
      account.clientEmail,
      account.privateKey,
      account.tokenUri,
    ].every((value) => typeof value === "string" && value.length > 0)
  ) {
    throw new Error("project_id, client_email or private_key is missing");
  }
  if (!/^[a-z0-9-]+$/.test(account.projectId))
    throw new Error("project_id is not a project id");
  if (account.tokenUri !== "https://oauth2.googleapis.com/token")
    throw new Error("token_uri is not Google");
  return account as ServiceAccount;
}

const base64url = (value: string | Buffer) =>
  Buffer.from(value).toString("base64url");

export class FcmSender implements PushSender {
  private account: ServiceAccount;
  private fetchFn: typeof fetch;
  private now: () => number;
  private access: { token: string; until: number } | null = null;

  constructor(options: {
    serviceAccount: string;
    fetchFn?: typeof fetch;
    now?: () => number;
  }) {
    this.account = readServiceAccount(options.serviceAccount);
    this.fetchFn = options.fetchFn ?? fetch;
    this.now = options.now ?? Date.now;
    // A key that cannot sign is found now, not at the first recap.
    this.signed("check");
  }

  private signed(payload: string): string {
    return createSign("RSA-SHA256")
      .update(payload)
      .sign(this.account.privateKey, "base64url");
  }

  // A Google access token for FCM, kept until a minute before it ends.
  private async accessToken(): Promise<string> {
    if (this.access && this.access.until > this.now()) return this.access.token;
    const at = Math.floor(this.now() / 1000);
    const head = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = base64url(
      JSON.stringify({
        iss: this.account.clientEmail,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: this.account.tokenUri,
        iat: at,
        exp: at + 3600,
      }),
    );
    const assertion = `${head}.${claims}.${this.signed(`${head}.${claims}`)}`;
    const response = await this.fetchFn(this.account.tokenUri, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }).toString(),
      signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
    });
    const body = (await response.json().catch(() => null)) as {
      access_token?: unknown;
      expires_in?: unknown;
    } | null;
    if (!response.ok || typeof body?.access_token !== "string")
      throw new Error(`google sign in answered ${response.status}`);
    const seconds =
      typeof body.expires_in === "number" ? body.expires_in : 3600;
    this.access = {
      token: body.access_token,
      until: this.now() + Math.max(0, seconds - 60) * 1000,
    };
    return body.access_token;
  }

  async send(
    token: string,
    message: PushMessage,
    jobId: string,
  ): Promise<PushResult> {
    try {
      const access = await this.accessToken();
      const response = await this.fetchFn(
        `https://fcm.googleapis.com/v1/projects/${this.account.projectId}/messages:send`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${access}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token,
              notification: { title: message.title, body: message.body },
              data: { jobId },
              // The channel the app makes before it asks for the permission (mobile/features/recap/push.ts).
              android: {
                priority: "high",
                notification: { channel_id: "recap" },
              },
            },
          }),
          signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
        },
      );
      if (response.ok) return "sent";
      // 404 UNREGISTERED: the app is gone from the phone. 400: the token is not a token.
      if (response.status === 404 || response.status === 400) return "gone";
      // A token Google no longer takes from us: sign in again next time.
      if (response.status === 401) this.access = null;
      return "failed";
    } catch {
      return "failed";
    }
  }
}
