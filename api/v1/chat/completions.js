import crypto from "node:crypto";
import {cors,supabase} from "../../_lib/server.js";
import {authenticateDeveloperKey,loadPublicModel,runProviderCompletion,writeUsage} from "../../_lib/publicApi.js";

export default async function handler(req,res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({error:{message:"Method not allowed",type:"invalid_request_error"}});
  const auth = await authenticateDeveloperKey(req);
  if (!auth) return res.status(401).json({error:{message:"A valid Nova API key is required.",type:"authentication_error"}});

  const body = req.body || {};
  const modelSlug = typeof body.model === "string" ? body.model : "";
  if (!modelSlug || !Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 40) {
    return res.status(400).json({error:{message:"Provide a model and between 1 and 40 messages.",type:"invalid_request_error"}});
  }
  const messages = [];
  for (const item of body.messages) {
    if (!item || !["system","user","assistant"].includes(item.role) || typeof item.content !== "string" || item.content.length > 16000) {
      return res.status(400).json({error:{message:"Each message needs a supported role and text content under 16000 characters.",type:"invalid_request_error"}});
    }
    messages.push({role:item.role,content:item.content});
  }

  try {
    const {data:allowed,error:limitError} = await supabase.rpc("consume_nova_rate_limit",{p_user_id:auth.user_id,p_limit:60,p_window_seconds:60});
    if (limitError) return res.status(503).json({error:{message:"Rate limiting is temporarily unavailable.",type:"server_error"}});
    if (!allowed) return res.status(429).json({error:{message:"API rate limit exceeded. Try again shortly.",type:"rate_limit_error"}});

    const model = await loadPublicModel(modelSlug);
    if (!model) return res.status(404).json({error:{message:"Model not found or not available.",type:"invalid_request_error"}});
    const started = Date.now();
    let result;
    try {
      result = await runProviderCompletion(model,messages,{temperature:body.temperature,max_tokens:body.max_tokens});
      await writeUsage({auth,model,result,status:"success",latency:Date.now()-started});
    } catch (providerError) {
      await writeUsage({auth,model,result:null,status:"error",latency:Date.now()-started});
      console.error("Nova public API provider error:",providerError.message);
      return res.status(502).json({error:{message:"The selected AI model is temporarily unavailable.",type:"provider_error"}});
    }

    return res.status(200).json({
      id:`chatcmpl-${crypto.randomUUID()}`,object:"chat.completion",created:Math.floor(Date.now()/1000),model:model.slug,
      choices:[{index:0,message:{role:"assistant",content:result.text},finish_reason:"stop"}],
      usage:{prompt_tokens:result.input,completion_tokens:result.output,total_tokens:result.input+result.output}
    });
  } catch (error) {
    console.error("Nova API request error:",error);
    return res.status(500).json({error:{message:"Unexpected server error.",type:"server_error"}});
  }
}
