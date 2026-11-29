import { createClient } from "@supabase/supabase-js";
import crypto from "node:crypto";

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY server environment variable.");
}
export const supabase = createClient(url || "https://placeholder.supabase.co", serviceKey || "missing-service-role-key", {
  auth: { persistSession: false, autoRefreshToken: false }
});

export function cors(res) {
  const origin = process.env.ALLOWED_ORIGIN;
  if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Max-Age", "600");
}

export function decrypt(value) {
  if (!process.env.KEY_ENCRYPTION_SECRET || process.env.KEY_ENCRYPTION_SECRET.length < 32) {
    throw new Error("KEY_ENCRYPTION_SECRET must be configured with at least 32 characters.");
  }
  if (typeof value !== "string") throw new Error("Encrypted API key is invalid.");
  const [ivHex, tagHex, dataHex] = value.split(":");
  if (!ivHex || !tagHex || !dataHex) throw new Error("Encrypted API key has an invalid format.");
  const key = crypto.createHash("sha256").update(process.env.KEY_ENCRYPTION_SECRET).digest();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
}

export async function getUser(req) {
  const header = req.headers.authorization || "";
  const token = header.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

export async function getAdmin(req) {
  const user = await getUser(req);
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const provider = user?.app_metadata?.provider;
  return !!user && !!adminEmail && user.email?.toLowerCase() === adminEmail && provider === "google";
}

export async function getKey() {
  const { data, error } = await supabase.from("ai_api_keys").select("*").eq("active", true).order("priority", { ascending: true });
  if (error) throw error;
  return (data || []).map(row => ({ ...row, plain: decrypt(row.encrypted_key) }));
}
