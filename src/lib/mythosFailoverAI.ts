import { GoogleGenerativeAI } from "@google/genai";
import OpenAI from "openai";

interface ProviderConfig {
  name: "OpenRouter" | "Groq" | "NVIDIA" | "Google AI Studio";
  priority: number;
  client: any;
  model: string;
}

export class MythosFailoverAI {
  private providers: ProviderConfig[] = [];

  constructor() {
    const openRouterKey = import.meta.env.VITE_OPENROUTER_API_KEY || process.env.OPENROUTER_API_KEY;
    const groqKey = import.meta.env.VITE_GROQ_API_KEY || process.env.GROQ_API_KEY;
    const nvidiaKey = import.meta.env.VITE_NVIDIA_API_KEY || process.env.NVIDIA_API_KEY;
    const googleKey = import.meta.env.VITE_GOOGLE_API_KEY || process.env.GOOGLE_API_KEY;

    if (openRouterKey) {
      this.providers.push({
        name: "OpenRouter",
        priority: 1,
        client: new OpenAI({ baseURL: "https://openrouter.ai/api/v1", apiKey: openRouterKey, dangerouslyAllowBrowser: true }),
        model: "anthropic/claude-3.5-sonnet"
      });
    }

    if (groqKey) {
      this.providers.push({
        name: "Groq",
        priority: 2,
        client: new OpenAI({ baseURL: "https://api.groq.com/openai/v1", apiKey: groqKey, dangerouslyAllowBrowser: true }),
        model: "llama-3.3-70b-versatile"
      });
    }

    if (nvidiaKey) {
      this.providers.push({
        name: "NVIDIA",
        priority: 3,
        client: new OpenAI({ baseURL: "https://integrate.api.nvidia.com/v1", apiKey: nvidiaKey, dangerouslyAllowBrowser: true }),
        model: "meta/llama-3.1-405b-instruct"
      });
    }
  }

  async request(prompt: string) {
    for (const provider of this.providers.sort((a, b) => a.priority - b.priority)) {
      try {
        return await provider.client.chat.completions.create({
          model: provider.model,
          messages: [{ role: "user", content: prompt }]
        });
      } catch (e) {
        console.error(`MythosAI Failover: ${provider.name} failed, trying next...`);
        continue;
      }
    }
    throw new Error("All AI providers failed.");
  }
}