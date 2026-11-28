import {supabase,cors,getAdmin} from "../_lib/server.js";
export default async function handler(req,res){cors(res);if(req.method==="OPTIONS")return res.status(204).end();if(!await getAdmin(req))return res.status(403).json({error:"Admin access required."});
 if(req.method==="GET"){const {data,error}=await supabase.from("ai_settings").select("*");if(error)return res.status(500).json({error:error.message});return res.json({settings:data});}
 if(req.method==="POST"){const {name,value}=req.body||{};if(!name||!value)return res.status(400).json({error:"name and value required"});const {error}=await supabase.from("ai_settings").upsert({name,value,updated_at:new Date().toISOString()});if(error)return res.status(500).json({error:error.message});return res.json({ok:true});}
 return res.status(405).json({error:"Method not allowed"});}
