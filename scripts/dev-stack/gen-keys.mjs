// Generates anon/service JWTs for the local stack from a shared secret.
import crypto from "node:crypto";
const secret = process.argv[2] || "super-secret-jwt-token-with-at-least-32-characters-long";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const sign = (payload) => {
  const h = b64({ alg: "HS256", typ: "JWT" });
  const p = b64(payload);
  const s = crypto.createHmac("sha256", secret).update(`${h}.${p}`).digest("base64url");
  return `${h}.${p}.${s}`;
};
const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365 * 10;
console.log(`ANON_KEY=${sign({ role: "anon", iss: "supabase-local", exp })}`);
console.log(`SERVICE_KEY=${sign({ role: "service_role", iss: "supabase-local", exp })}`);
