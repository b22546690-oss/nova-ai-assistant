import crypto from "node:crypto";
import {supabase,cors,getAdmin} from "../_lib/server.js";

function encrypt(value) {
  const secret = process.env.KEY_ENCRYPTION_SECRET;
  if (!secret || secret.length < 32) throw new Error("KEY_ENCRYPTION_SECRET must be at least 32 characters.");
  const key = crypto.createHash("sha256").update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return `${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${data.toString("hex")}`;
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (!await getAdmin(req)) return res.status(403).json({error:"Admin access required."});

  if (req.method === "GET") {
    const {data,error} = await supabase.from("ai_api_keys")
      .select("id,label,provider,active,priority,use_count,last_used_at,last_error,created_at")
      .order("priority");
    if (error) return res.status(500).json({error:"Unable to load API key records."});
    return res.status(200).json({keys:data});
  }

  if (req.method === "POST") {
    const {label,apiKey,priority=100,provider="gemini"} = req.body || {};
    if (!["gemini","openai","anthropic"].includes(provider)) return res.status(400).json({error:"Unsupported provider."});
    if (typeof apiKey !== "string" || apiKey.length < 10 || apiKey.length > 500) {
      return res.status(400).json({error:"A valid API key is required."});
    }
    if (!Number.isInteger(priority) || priority < 0 || priority > 10000) {
      return res.status(400).json({error:"Priority must be an integer between 0 and 10000."});
    }
    try {
      const {data,error} = await supabase.from("ai_api_keys")
        .insert({label:typeof label==="string" ? label.slice(0,80) : "Gemini key",encrypted_key:encrypt(apiKey),priority,provider,active:true})
        .select("id,label,provider,active,priority").single();
      if (error) return res.status(500).json({error:"Unable to save API key."});
      return res.status(201).json({key:data});
    } catch (error) {
      return res.status(500).json({error:error.message});
    }
  }

  if (req.method === "PATCH") {
    const {id,active,priority,label} = req.body || {};
    if (typeof id !== "string") return res.status(400).json({error:"Key id is required."});
    const update = {};
    if (typeof active === "boolean") update.active = active;
    if (Number.isInteger(priority) && priority >= 0 && priority <= 10000) update.priority = priority;
    if (typeof label === "string" && label.trim()) update.label = label.trim().slice(0,80);
    if (!Object.keys(update).length) return res.status(400).json({error:"No valid fields to update."});
    const {error} = await supabase.from("ai_api_keys").update(update).eq("id",id);
    if (error) return res.status(500).json({error:"Unable to update API key."});
    return res.status(200).json({ok:true});
  }

  if (req.method === "DELETE") {
    const {id} = req.body || {};
    if (typeof id !== "string") return res.status(400).json({error:"Key id is required."});
    const {error} = await supabase.from("ai_api_keys").delete().eq("id",id);
    if (error) return res.status(500).json({error:"Unable to delete API key."});
    return res.status(200).json({ok:true});
  }

  return res.status(405).json({error:"Method not allowed"});
}
