import crypto from "node:crypto";
import {supabase,getKey} from "./server.js";

export async function authenticateDeveloperKey(req) {
  const token = (req.headers.authorization || "").match(/^Bearer\s+(nv_live_[a-f0-9]{64})$/i)?.[1];
  if (!token) return null;
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  const {data,error} = await supabase.from("user_api_keys")
    .select("id,user_id").eq("key_hash",hash).is("revoked_at",null).maybeSingle();
  if (error || !data) return null;
  await supabase.from("user_api_keys").update({last_used_at:new Date().toISOString()}).eq("id",data.id);
  return data;
}

export async function loadPublicModel(slug) {
  const {data,error} = await supabase.from("ai_models")
    .select("slug,display_name,provider,provider_model_id,context_window")
    .eq("slug",slug).eq("active",true).maybeSingle();
  if (error) throw error;
  return data;
}

export async function runProviderCompletion(model,messages,options={}) {
  const keys = await getKey();
  const key = keys.find(item => item.provider === model.provider);
  if (!key) throw new Error(`No active ${model.provider} provider key is configured.`);
  const temperature = Number.isFinite(options.temperature) ? Math.max(0,Math.min(2,options.temperature)) : 0.7;
  const maxTokens = Number.isInteger(options.max_tokens) ? Math.max(1,Math.min(8192,options.max_tokens)) : 2048;
  let response, payload;

  if (model.provider === "openai") {
    response = await fetch("https://api.openai.com/v1/chat/completions", {
      method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${key.plain}`},
      body:JSON.stringify({model:model.provider_model_id,messages,temperature,max_tokens:maxTokens})
    });
    payload = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(payload.error?.message || `OpenAI HTTP ${response.status}`);
    return {text:payload.choices?.[0]?.message?.content || "",input:payload.usage?.prompt_tokens || 0,output:payload.usage?.completion_tokens || 0};
  }

  if (model.provider === "anthropic") {
    const system = messages.filter(m=>m.role==="system").map(m=>m.content).join("\n");
    const conversation = messages.filter(m=>m.role!=="system").map(m=>({role:m.role==="assistant"?"assistant":"user",content:m.content}));
    response = await fetch("https://api.anthropic.com/v1/messages", {
      method:"POST",headers:{"Content-Type":"application/json","x-api-key":key.plain,"anthropic-version":"2023-06-01"},
      body:JSON.stringify({model:model.provider_model_id,max_tokens:maxTokens,temperature,system,messages:conversation})
    });
    payload = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(payload.error?.message || `Anthropic HTTP ${response.status}`);
    return {text:(payload.content || []).filter(p=>p.type==="text").map(p=>p.text).join(""),input:payload.usage?.input_tokens || 0,output:payload.usage?.output_tokens || 0};
  }

  if (model.provider === "gemini") {
    const system = messages.filter(m=>m.role==="system").map(m=>m.content).join("\n");
    const contents = messages.filter(m=>m.role!=="system").map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content}]}));
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.provider_model_id)}:generateContent`, {
      method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key.plain},
      body:JSON.stringify({contents,...(system?{systemInstruction:{parts:[{text:system}]}}:{}),generationConfig:{temperature,maxOutputTokens:maxTokens}})
    });
    payload = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(payload.error?.message || `Gemini HTTP ${response.status}`);
    return {text:(payload.candidates?.[0]?.content?.parts || []).map(p=>p.text || "").join(""),input:payload.usageMetadata?.promptTokenCount || 0,output:payload.usageMetadata?.candidatesTokenCount || 0};
  }

  throw new Error("Unsupported model provider.");
}

export async function writeUsage({auth,model,result,status,latency}) {
  await supabase.from("api_usage").insert({
    user_id:auth.user_id,api_key_id:auth.id,model_slug:model.slug,provider:model.provider,
    input_tokens:result?.input || 0,output_tokens:result?.output || 0,status,
    latency_ms:Math.max(0,Math.round(latency))
  });
}
