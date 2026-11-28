import {supabase,cors,getAdmin} from "../_lib/server.js";

export default async function handler(req,res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (!await getAdmin(req)) return res.status(403).json({error:"Admin access required."});

  if (req.method === "GET") {
    const {data,error} = await supabase.from("ai_models").select("*").order("provider").order("display_name");
    if (error) return res.status(500).json({error:"Unable to load model catalogue."});
    return res.status(200).json({models:data || []});
  }

  if (req.method === "POST") {
    const body = req.body || {};
    const required = ["slug","display_name","provider","provider_model_id"];
    if (required.some(k=>typeof body[k] !== "string" || !body[k].trim())) return res.status(400).json({error:"slug, display_name, provider and provider_model_id are required."});
    if (!["gemini","openai","anthropic"].includes(body.provider)) return res.status(400).json({error:"Unsupported provider."});
    if (!/^[a-z0-9][a-z0-9._-]{1,79}$/.test(body.slug)) return res.status(400).json({error:"Slug must be lowercase and URL-safe."});
    const {data,error} = await supabase.from("ai_models").insert({
      slug:body.slug,display_name:body.display_name.slice(0,100),provider:body.provider,
      provider_model_id:body.provider_model_id.slice(0,120),
      description:typeof body.description==="string"?body.description.slice(0,500):null,
      context_window:Number.isInteger(body.context_window)?body.context_window:null,
      input_price_per_million:Number.isFinite(body.input_price_per_million)?body.input_price_per_million:0,
      output_price_per_million:Number.isFinite(body.output_price_per_million)?body.output_price_per_million:0,
      active:body.active===true,is_default:false
    }).select("*").single();
    if (error) return res.status(500).json({error:"Unable to create model. Check that the slug is unique."});
    return res.status(201).json({model:data});
  }

  if (req.method === "PATCH") {
    const {id,active,is_default,display_name,description,context_window} = req.body || {};
    if (typeof id !== "string") return res.status(400).json({error:"Model id is required."});
    const update = {};
    if (typeof active === "boolean") update.active=active;
    if (typeof is_default === "boolean") update.is_default=is_default;
    if (typeof display_name === "string" && display_name.trim()) update.display_name=display_name.trim().slice(0,100);
    if (typeof description === "string") update.description=description.slice(0,500);
    if (Number.isInteger(context_window) && context_window>0) update.context_window=context_window;
    if (!Object.keys(update).length) return res.status(400).json({error:"No valid model fields supplied."});
    if (update.is_default===true) {
      const {data:target,error:targetError}=await supabase.from("ai_models").select("slug").eq("id",id).eq("active",true).maybeSingle();
      if (targetError || !target) return res.status(400).json({error:"Only an active model can be the default."});
      const {error:clearError}=await supabase.from("ai_models").update({is_default:false}).neq("id",id);
      if (clearError) return res.status(500).json({error:"Unable to update default model."});
    }
    const {error}=await supabase.from("ai_models").update(update).eq("id",id);
    if (error) return res.status(500).json({error:"Unable to update model."});
    return res.status(200).json({ok:true});
  }

  return res.status(405).json({error:"Method not allowed."});
}
