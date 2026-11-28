import { createClient } from "@supabase/supabase-js";
import crypto from "node:crypto";
export const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {auth:{persistSession:false}});
export function cors(res){res.setHeader("Access-Control-Allow-Origin", process.env.ALLOWED_ORIGIN || "*");res.setHeader("Access-Control-Allow-Headers","Content-Type, Authorization");res.setHeader("Access-Control-Allow-Methods","GET, POST, OPTIONS");}
export function decrypt(value){const [ivHex,tagHex,dataHex]=value.split(":");const key=crypto.createHash("sha256").update(process.env.KEY_ENCRYPTION_SECRET||"").digest();const d=crypto.createDecipheriv("aes-256-gcm",key,Buffer.from(ivHex,"hex"));d.setAuthTag(Buffer.from(tagHex,"hex"));return Buffer.concat([d.update(Buffer.from(dataHex,"hex")),d.final()]).toString();}
export async function getAdmin(req){const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!token)return false;const {data:{user}}=await supabase.auth.getUser(token);return !!user&&user.email===process.env.ADMIN_EMAIL;}
export async function getKey(){const {data,error}=await supabase.from("ai_api_keys").select("*").eq("active",true).order("priority",{ascending:true});if(error)throw error;return (data||[]).map(row=>({...row,plain:decrypt(row.encrypted_key)}));}
