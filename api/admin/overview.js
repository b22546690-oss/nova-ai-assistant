import {supabase,cors,getAdmin} from "../_lib/server.js";

export default async function handler(req,res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({error:"Method not allowed."});
  if (!await getAdmin(req)) return res.status(403).json({error:"Admin access required."});

  try {
    const [usersResult,modelsResult,activeModelsResult,keysResult,usageResult,users] = await Promise.all([
      supabase.from("user_profiles").select("user_id",{count:"exact",head:true}),
      supabase.from("ai_models").select("id",{count:"exact",head:true}),
      supabase.from("ai_models").select("id",{count:"exact",head:true}).eq("active",true),
      supabase.from("user_api_keys").select("id",{count:"exact",head:true}),
      supabase.from("api_usage").select("id",{count:"exact",head:true}),
      supabase.auth.admin.listUsers({page:1,perPage:20})
    ]);
    const failure=[usersResult,modelsResult,activeModelsResult,keysResult,usageResult].find(x=>x.error);
    if (failure) throw failure.error;
    if (users.error) throw users.error;
    return res.status(200).json({
      userCount:usersResult.count||0,
      modelCount:modelsResult.count||0,
      activeModelCount:activeModelsResult.count||0,
      apiKeyCount:keysResult.count||0,
      usageCount:usageResult.count||0,
      users:(users.data?.users||[]).map(u=>({
        id:u.id,email:u.email||null,created_at:u.created_at,
        email_confirmed_at:u.email_confirmed_at||null
      }))
    });
  } catch (error) {
    console.error("Admin overview failed:",error.message);
    return res.status(500).json({error:"Unable to load admin overview. Check Supabase service-role configuration."});
  }
}
