import "server-only";

import { argon2idAsync } from "@noble/hashes/argon2.js";

const DEFAULT_OPTIONS = {
  m: 19_456,
  t: 2,
  p: 1,
  dkLen: 32,
} as const;

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/u, "");
}

function base64UrlToBytes(value: string) {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) {
    return false;
  }

  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derivedKey = await argon2idAsync(password, salt, DEFAULT_OPTIONS);

  return [
    "argon2id",
    "v=19",
    `m=${DEFAULT_OPTIONS.m},t=${DEFAULT_OPTIONS.t},p=${DEFAULT_OPTIONS.p}`,
    bytesToBase64Url(salt),
    bytesToBase64Url(derivedKey),
  ].join("$");
}

export async function verifyPassword(password: string, encodedHash: string) {
  const parts = encodedHash.split("$");
  if (parts.length !== 5 || parts[0] !== "argon2id" || parts[1] !== "v=19") {
    return false;
  }

  const parameters = Object.fromEntries(
    parts[2].split(",").map((entry) => {
      const [key, value] = entry.split("=");
      return [key, Number(value)];
    }),
  );

  if (
    !Number.isInteger(parameters.m) ||
    !Number.isInteger(parameters.t) ||
    !Number.isInteger(parameters.p) ||
    parameters.m < 8 ||
    parameters.t < 1 ||
    parameters.p < 1
  ) {
    return false;
  }

  try {
    const salt = base64UrlToBytes(parts[3]);
    const expected = base64UrlToBytes(parts[4]);
    const actual = await argon2idAsync(password, salt, {
      m: parameters.m,
      t: parameters.t,
      p: parameters.p,
      dkLen: expected.length,
    });

    return constantTimeEqual(actual, expected);
  } catch {
    return false;
  }
}
