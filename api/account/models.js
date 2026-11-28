import {supabase,cors,getUser} from "../_lib/server.js";

export default async function handler(req,res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({error:"Method not allowed"});
  const user = await getUser(req);
  if (!user) return res.status(401).json({error:"Sign in to view available models."});
  const {data,error} = await supabase.from("ai_models")
    .select("slug,display_name,provider,description,context_window,input_price_per_million,output_price_per_million,is_default")
    .eq("active",true).order("display_name");
  if (error) return res.status(500).json({error:"Unable to load model catalogue."});
  return res.status(200).json({models:data || []});
}
