import type { Response } from "express";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const REQUEST_TIMEOUT_MS = 30_000;

const OPENROUTER_MODELS = [
  "google/gemini-2.0-flash-lite-001",
  "openai/gpt-4o-mini",
  "google/gemini-2.0-flash-001",
  "openai/gpt-3.5-turbo",
  "cohere/command-r-08-2024",
  "meta-llama/llama-3.3-70b-instruct:free",
  "meta-llama/llama-3.2-3b-instruct:free",
  "nousresearch/hermes-3-llama-3.1-405b:free",
];

const SKIP_STATUSES = new Set([402, 404, 400]);

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

function getApiKey(): string | null {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    console.error("[OpenRouter] OPENROUTER_API_KEY is not set");
    return null;
  }
  return key;
}

function buildHeaders(apiKey: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
    "HTTP-Referer": "https://velora.app",
    "X-Title": "Velora Trading Education",
  };
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...options, signal: controller.signal });
    return resp;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCompletion(
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  maxTokens: number,
  temperature: number,
  stream: boolean
): Promise<globalThis.Response | null> {
  try {
    const resp = await fetchWithTimeout(
      OPENROUTER_URL,
      {
        method: "POST",
        headers: buildHeaders(apiKey),
        body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature, stream }),
      },
      REQUEST_TIMEOUT_MS
    );
    if (SKIP_STATUSES.has(resp.status)) {
      const body = await resp.text();
      console.warn(`[OpenRouter] Model ${model} unavailable — status=${resp.status} body=${body.slice(0, 150)}`);
      return null;
    }
    if (resp.status === 429) {
      const body = await resp.text();
      console.warn(`[OpenRouter] Model ${model} rate-limited — trying next model. body=${body.slice(0, 100)}`);
      return null;
    }
    if (resp.status === 503) {
      console.warn(`[OpenRouter] Model ${model} service unavailable — trying next model`);
      return null;
    }
    return resp;
  } catch (err: any) {
    if (err?.name === "AbortError") {
      console.warn(`[OpenRouter] Timeout (${REQUEST_TIMEOUT_MS}ms) for model=${model} — skipping`);
    } else {
      console.error(`[OpenRouter] Fetch error for model ${model}:`, err?.message ?? err);
    }
    return null;
  }
}

export async function callOpenRouter(
  messages: ChatMessage[],
  options: { maxTokens?: number; temperature?: number } = {}
): Promise<string | null> {
  const apiKey = getApiKey();
  if (!apiKey) return null;

  const { maxTokens = 2048, temperature = 0.7 } = options;

  for (const model of OPENROUTER_MODELS) {
    console.log(`[OpenRouter] Request — model=${model} messages=${messages.length}`);

    try {
      const response = await fetchCompletion(apiKey, model, messages, maxTokens, temperature, false);
      if (!response) continue;

      if (!response.ok) {
        const errText = await response.text();
        console.error(`[OpenRouter] Request failed — model=${model} status=${response.status} body=${errText.slice(0, 200)}`);
        continue;
      }

      const json = (await response.json()) as any;
      const content = (json?.choices?.[0]?.message?.content ?? "").trim();

      if (!content) {
        console.error(`[OpenRouter] Empty content from model=${model}`);
        continue;
      }

      console.log(`[OpenRouter] Response received — model=${model} chars=${content.length}`);
      return content;
    } catch (err) {
      console.error(`[OpenRouter] Error with model=${model}:`, err);
      continue;
    }
  }

  console.error("[OpenRouter] All models failed — no response available");
  return null;
}

export async function streamOpenRouter(
  messages: ChatMessage[],
  res: Response,
  options: { maxTokens?: number; temperature?: number } = {}
): Promise<string> {
  const apiKey = getApiKey();

  if (!apiKey) {
    const msg = "AI is currently unavailable.";
    res.write(`data: ${JSON.stringify({ content: msg })}\n\n`);
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
    return msg;
  }

  const { maxTokens = 1024, temperature = 0.7 } = options;

  for (const model of OPENROUTER_MODELS) {
    console.log(`[OpenRouter] Stream request — model=${model} messages=${messages.length}`);

    let response: globalThis.Response | null = null;
    try {
      response = await fetchCompletion(apiKey, model, messages, maxTokens, temperature, true);
      if (!response) continue;

      if (!response.ok || !response.body) {
        const errText = await response.text();
        console.error(`[OpenRouter] Stream failed — model=${model} status=${response.status} body=${errText.slice(0, 200)}`);
        continue;
      }
    } catch (err) {
      console.error(`[OpenRouter] Stream fetch error model=${model}:`, err);
      continue;
    }

    try {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        for (const line of chunk.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const data = line.replace("data: ", "").trim();
          if (data === "[DONE]") continue;
          try {
            const parsed = JSON.parse(data);
            const delta = parsed?.choices?.[0]?.delta?.content ?? "";
            if (delta) {
              fullContent += delta;
              res.write(`data: ${JSON.stringify({ content: delta })}\n\n`);
            }
          } catch {}
        }
      }

      if (fullContent.trim().length === 0) {
        console.warn(`[OpenRouter] Stream produced empty content — model=${model}, trying next`);
        continue;
      }

      console.log(`[OpenRouter] Stream complete — model=${model} chars=${fullContent.length}`);
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
      return fullContent;
    } catch (err) {
      console.error(`[OpenRouter] Stream read error model=${model}:`, err);
      continue;
    }
  }

  const errMsg = "AI service temporarily unavailable. Please try again in a moment.";
  try {
    res.write(`data: ${JSON.stringify({ content: errMsg })}\n\n`);
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch {}
  return errMsg;
}
