import { supabase, cors, getKey, getUser } from "./_lib/server.js";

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
    const history = historyInput
      .filter(item => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
      .map(item => ({ role: item.role === "assistant" ? "model" : "user", parts: [{ text: item.content.slice(0, MAX_HISTORY_CHARS) }] }));

    const { data: allowed, error: limitError } = await supabase.rpc("consume_nova_rate_limit", {
      p_user_id: user.id,
      p_limit: 30,
      p_window_seconds: 60
    });
    if (limitError) {
      console.error("Rate-limit check failed:", limitError.message);
      return res.status(503).json({ error: "Nova is temporarily unavailable. Please try again shortly." });
    }
    if (!allowed) return res.status(429).json({ error: "You are sending messages too quickly. Please wait a minute." });

    const { data: config, error: configError } = await supabase.from("ai_settings").select("value").eq("name", "chat_model").maybeSingle();
    if (configError) throw configError;
    const model = typeof config?.value === "string" && /^[a-zA-Z0-9._-]{1,100}$/.test(config.value)
      ? config.value
      : "gemini-2.5-flash";

    const keys = await getKey();
    if (!keys.length) return res.status(503).json({ error: "No active Gemini API keys are configured." });

    const contents = [...history, { role: "user", parts: [{ text: message }] }];
    let lastStatus = 502;
    for (const key of keys) {
      try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key.plain },
          body: JSON.stringify({ contents, generationConfig: { temperature: 0.7, maxOutputTokens: 2048 } })
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          lastStatus = response.status;
          await supabase.from("ai_api_keys").update({ last_error: `Gemini HTTP ${response.status}` }).eq("id", key.id);
          if ([400, 401, 403, 404, 429, 500, 503].includes(response.status)) continue;
          break;
        }
        const answer = payload.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("") || "";
        if (!answer) return res.status(502).json({ error: "The AI provider returned an empty response." });
        await supabase.from("ai_api_keys").update({
          last_used_at: new Date().toISOString(),
          use_count: (key.use_count || 0) + 1,
          last_error: null
        }).eq("id", key.id);
        return res.status(200).json({ text: answer, model });
      } catch (error) {
        console.error("Gemini provider request failed:", error.message);
      }
    }
    return res.status(502).json({ error: lastStatus === 429 ? "AI provider quota reached. Please try again later." : "All configured AI providers are currently unavailable." });
  } catch (error) {
    console.error("Nova chat handler error:", error);
    return res.status(500).json({ error: "An unexpected server error occurred." });
  }
}
