import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

process.env.TOKEN_ENC_KEY = randomBytes(32).toString("base64");
const { encrypt, decrypt } = await import("../lib/crypto.ts");

test("encrypt/decrypt round trip", () => {
  const t = "prsa_abc123";
  const c = encrypt(t);
  assert.notEqual(c, t);
  assert.ok(!c.includes(t));
  assert.equal(decrypt(c), t);
});

test("tampering is rejected", () => {
  const parts = encrypt("prsa_x").split(":");
  parts[3] = Buffer.from("zzzz").toString("base64");
  assert.throws(() => decrypt(parts.join(":")));
});

test("each encryption uses a fresh IV", () => {
  assert.notEqual(encrypt("prsa_x"), encrypt("prsa_x"));
});
