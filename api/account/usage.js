import {supabase,cors,getUser} from "../_lib/server.js";

export default async function handler(req,res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({error:"Method not allowed"});
  const user = await getUser(req);
  if (!user) return res.status(401).json({error:"Sign in to view API usage."});
  const {data,error} = await supabase.from("api_usage")
    .select("id,model_slug,provider,input_tokens,output_tokens,status,latency_ms,created_at")
    .eq("user_id",user.id).order("created_at",{ascending:false}).limit(100);
  if (error) return res.status(500).json({error:"Unable to load usage."});
  return res.status(200).json({usage:data || []});
}
