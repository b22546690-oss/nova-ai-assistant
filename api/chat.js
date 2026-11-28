import {supabase, cors, getKey} from "./_lib/server.js";
export default async function handler(req,res){
 cors(res);if(req.method==="OPTIONS")return res.status(204).end();if(req.method!=="POST")return res.status(405).json({error:"Method not allowed"});
 const {message,history=[]}=req.body||{};if(typeof message!=="string"||!message.trim())return res.status(400).json({error:"Message is required"});
 try{
  const keys=await getKey();if(!keys.length)return res.status(503).json({error:"No active Gemini API keys configured."});
  const {data:cfg}=await supabase.from("ai_settings").select("value").eq("name","chat_model").maybeSingle();const model=cfg?.value||"gemini-3.5-flash";
  const contents=[...history.filter(x=>["user","assistant"].includes(x.role)).map(x=>({role:x.role==="assistant"?"model":"user",parts:[{text:String(x.content).slice(0,12000)}]})),{role:"user",parts:[{text:message.slice(0,12000)}]}];
  let lastError;
  for(const key of keys){try{
   const url=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key.plain)}`;
   const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contents,generationConfig:{temperature:0.7,maxOutputTokens:2048}})});
   const payload=await response.json();if(!response.ok){lastError=new Error(payload.error?.message||`Gemini returned ${response.status}`);if([400,401,403,404,429,500,503].includes(response.status))continue;throw lastError;}
   const answer=payload.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||"No text response returned.";
   await supabase.from("ai_api_keys").update({last_used_at:new Date().toISOString(),use_count:(key.use_count||0)+1,last_error:null}).eq("id",key.id);
   return res.status(200).json({text:answer,model});
  }catch(e){lastError=e;}}
  return res.status(502).json({error:`All active API keys failed. ${lastError?.message||""}`});
 }catch(e){return res.status(500).json({error:e.message||"Server error"});}
}