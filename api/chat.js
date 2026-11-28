import { supabase, cors, getUser } from "./_lib/server.js";
import { loadPublicModel, runProviderCompletion, writeUsage } from "./_lib/publicApi.js";

const MAX_MESSAGE_CHARS = 12000;
const MAX_HISTORY_ITEMS = 16;
const MAX_HISTORY_CHARS = 6000;

export default async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const user = await getUser(req);
    if (!user) return res.status(401).json({ error: "Please sign in to use Nova AI." });
    const body = req.body || {};
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) return res.status(400).json({ error: "Message is required." });
    if (message.length > MAX_MESSAGE_CHARS) return res.status(413).json({ error: "Message is too long." });

    const historyInput = Array.isArray(body.history) ? body.history.slice(-MAX_HISTORY_ITEMS) : [];
    const messages = historyInput
      .filter(item => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
      .map(item => ({ role: item.role === "assistant" ? "assistant" : "user", content: item.content.slice(0, MAX_HISTORY_CHARS) }));
    messages.push({role:"user",content:message});

    const { data: allowed, error: limitError } = await supabase.rpc("consume_nova_rate_limit", {
      p_user_id: user.id, p_limit: 30, p_window_seconds: 60
    });
    if (limitError) {
      console.error("Rate-limit check failed:", limitError.message);
      return res.status(503).json({ error: "Nova is temporarily unavailable. Please try again shortly." });
    }
    if (!allowed) return res.status(429).json({ error: "You are sending messages too quickly. Please wait a minute." });

    let model;
    if (typeof body.model === "string" && body.model) {
      model = await loadPublicModel(body.model);
    } else {
      const {data,error} = await supabase.from("ai_models").select("slug,display_name,provider,provider_model_id,context_window")
        .eq("active",true).eq("is_default",true).maybeSingle();
      if (error) throw error;
      model = data;
    }
    if (!model) return res.status(400).json({error:"No active model is selected. Ask the administrator to enable a model."});

    const started = Date.now();
    try {
      const result = await runProviderCompletion(model,messages,{temperature:0.7,max_tokens:2048});
      await writeUsage({auth:{user_id:user.id,id:null},model,result,status:"success",latency:Date.now()-started});
      return res.status(200).json({text:result.text,model:model.slug,usage:{input_tokens:result.input,output_tokens:result.output}});
    } catch (providerError) {
      await writeUsage({auth:{user_id:user.id,id:null},model,result:null,status:"error",latency:Date.now()-started});
      console.error("Nova model request failed:",providerError.message);
      return res.status(502).json({error:"The selected AI model is temporarily unavailable."});
    }
  } catch (error) {
    console.error("Nova chat handler error:", error);
    return res.status(500).json({ error: "An unexpected server error occurred." });
  }
}
