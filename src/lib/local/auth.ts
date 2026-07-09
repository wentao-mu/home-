import crypto from "node:crypto";
import { cookies } from "next/headers";

import { getDb, getSettingValue, verifyPassword } from "@/lib/local/db";
import type { AppRole, Profile } from "@/types/app";

type LocalProfileRow = {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: AppRole;
  active: 0 | 1;
};

const sessionCookieName = "vehicle_local_session";
const sessionMaxAgeSeconds = 60 * 60 * 24 * 30;

function signingSecret() {
  const secret = getSettingValue("session_secret");

  if (!secret) {
    throw new Error("本地会话密钥不存在");
  }

  return secret;
}

function sign(payload: string) {
  return crypto
    .createHmac("sha256", signingSecret())
    .update(payload)
    .digest("hex");
}

function toProfile(row: LocalProfileRow): Profile {
  return {
    id: row.id,
    full_name: row.full_name,
    role: row.role,
    active: row.active === 1
  };
}

function readToken(value: string | undefined) {
  if (!value) {
    return null;
  }

  const [userId, expiresAtText, signature] = value.split(".");

  if (!userId || !expiresAtText || !signature) {
    return null;
  }

  const payload = `${userId}.${expiresAtText}`;
  const expectedSignature = sign(payload);

  if (
    expectedSignature.length !== signature.length ||
    !crypto.timingSafeEqual(
      Buffer.from(expectedSignature),
      Buffer.from(signature)
    )
  ) {
    return null;
  }

  const expiresAt = Number.parseInt(expiresAtText, 10);

  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
    return null;
  }

  return userId;
}

export async function getLocalProfile() {
  const cookieStore = await cookies();
  const userId = readToken(cookieStore.get(sessionCookieName)?.value);

  if (!userId) {
    return null;
  }

  const row = getDb()
    .prepare(
      "select id, email, password_hash, full_name, role, active from profiles where id = ?"
    )
    .get(userId) as LocalProfileRow | undefined;

  if (!row || row.active !== 1) {
    return null;
  }

  return toProfile(row);
}

export async function signInLocal(email: string, password: string) {
  const row = getDb()
    .prepare(
      "select id, email, password_hash, full_name, role, active from profiles where lower(email) = lower(?)"
    )
    .get(email) as LocalProfileRow | undefined;

  if (!row || row.active !== 1 || !verifyPassword(password, row.password_hash)) {
    return false;
  }

  const expiresAt = Date.now() + sessionMaxAgeSeconds * 1000;
  const payload = `${row.id}.${expiresAt}`;
  const cookieStore = await cookies();

  cookieStore.set(sessionCookieName, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
    maxAge: sessionMaxAgeSeconds
  });

  return true;
}

export async function signOutLocal() {
  const cookieStore = await cookies();
  cookieStore.delete(sessionCookieName);
}

export async function requireLocalProfile() {
  const profile = await getLocalProfile();

  if (!profile) {
    return null;
  }

  return profile;
}
