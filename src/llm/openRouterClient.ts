import axios from "axios";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type OpenRouterOptions = {
  model?: string;
  referer?: string;
  appName?: string;
};

export async function chatComplete(
  messages: ChatMessage[],
  options: OpenRouterOptions = {}
): Promise<{ content: string; model: string }> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("Missing OPENROUTER_API_KEY in environment");
  }

  const model = options.model || process.env.OPENROUTER_MODEL || "deepseek/deepseek-chat-v3-0324:free";

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };

  const referer = options.referer || process.env.OPENROUTER_SITE_URL;
  if (referer) headers["HTTP-Referer"] = referer;
  const appName = options.appName || process.env.OPENROUTER_APP_NAME || "log-tactician";
  if (appName) headers["X-Title"] = appName;

  const response = await axios.post(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      model,
      messages,
      temperature: 0.3,
      max_tokens: 4000,
    },
    { headers }
  );

  const choice = response.data?.choices?.[0];
  const content: string = choice?.message?.content ?? "";
  const usedModel: string = response.data?.model ?? model;
  return { content, model: usedModel };
}