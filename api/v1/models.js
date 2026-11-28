import {cors} from "../_lib/server.js";
import {authenticateDeveloperKey,supabase} from "../_lib/publicApi.js";

export default async function handler(req,res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({error:{message:"Method not allowed",type:"invalid_request_error"}});
  const auth = await authenticateDeveloperKey(req);
  if (!auth) return res.status(401).json({error:{message:"A valid Nova API key is required.",type:"authentication_error"}});
  const {data,error} = await supabase.from("ai_models").select("slug,display_name,provider,context_window").eq("active",true).order("display_name");
  if (error) return res.status(500).json({error:{message:"Unable to load model catalogue.",type:"server_error"}});
  return res.status(200).json({object:"list",data:(data||[]).map(m=>({id:m.slug,object:"model",created:0,owned_by:m.provider,name:m.display_name,context_window:m.context_window}))});
}
