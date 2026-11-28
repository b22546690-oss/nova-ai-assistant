import crypto from "node:crypto";
import {supabase,cors,getUser} from "../_lib/server.js";

export default async function handler(req,res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  const user = await getUser(req);
  if (!user) return res.status(401).json({error:"Sign in to manage API keys."});

  if (req.method === "GET") {
    const {data,error} = await supabase.from("user_api_keys")
      .select("id,name,key_prefix,last_used_at,expires_at,revoked_at,created_at")
      .eq("user_id",user.id).order("created_at",{ascending:false});
    if (error) return res.status(500).json({error:"Unable to load API keys."});
    return res.status(200).json({keys:data});
  }

  if (req.method === "POST") {
    const name = typeof req.body?.name === "string" ? req.body.name.trim().slice(0,60) : "";
    if (!name) return res.status(400).json({error:"Give this API key a name."});
    const raw = `nv_live_${crypto.randomBytes(32).toString("hex")}`;
    const keyHash = crypto.createHash("sha256").update(raw).digest("hex");
    const {data,error} = await supabase.from("user_api_keys").insert({
      user_id:user.id,name,key_prefix:raw.slice(0,16),key_hash:keyHash
    }).select("id,name,key_prefix,created_at").single();
    if (error) return res.status(500).json({error:"Unable to create API key."});
    return res.status(201).json({key:data,secret:raw,message:"Copy this key now. It will not be shown again."});
  }

  if (req.method === "DELETE") {
    const id = req.body?.id;
    if (typeof id !== "string") return res.status(400).json({error:"API key id is required."});
    const {data,error} = await supabase.from("user_api_keys")
      .update({revoked_at:new Date().toISOString()})
      .eq("id",id).eq("user_id",user.id).is("revoked_at",null)
      .select("id").maybeSingle();
    if (error) return res.status(500).json({error:"Unable to revoke API key."});
    if (!data) return res.status(404).json({error:"API key not found."});
    return res.status(200).json({ok:true});
  }
  return res.status(405).json({error:"Method not allowed"});
}
