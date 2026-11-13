import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { zenodoSoftware } from "./projects";

const Input = z.object({ projectId: z.string().max(40), question: z.string().trim().min(3).max(500) });

export const askAboutProject = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data }) => {
    const project = zenodoSoftware.find((p) => p.id === data.projectId);
    if (!project) return { error: "Unknown project." };
    const key = process.env['LOVABLE_API_KEY'];
    if (!key) return { error: "The assistant is not configured." };

    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        stream: true,
        store: false,
        reasoning: { effort: "low" },
        instructions:
          "You summarize Dr. Raouf Roshdy's AI medical projects for website visitors. Use ONLY the published details provided. If the details don't answer the question, say so plainly and suggest opening the DOI record. Answer in 2-5 short sentences, plain text, no markdown. Never give individual medical advice.",
        input: `Project: ${project.title}\nReleased: ${project.date}\nDOI: https://doi.org/${project.doi}\nPublished details: ${project.details}\n\nVisitor question: ${data.question}`,
      }),
    });
    if (!res.ok || !res.body) {
      console.error("AI gateway error", res.status, await res.text().catch(() => ""));
      if (res.status === 429) return { error: "Too many requests right now — please try again in a minute." };
      if (res.status === 402 || res.status === 403) return { error: "The assistant is temporarily unavailable." };
      return { error: "Could not generate a summary. Please try again." };
    }

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "", text = "", refused = false;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const ev = JSON.parse(payload);
          if (ev.type === "response.output_text.delta") text += ev.delta;
          if (ev.type === "response.refusal.delta") refused = true;
          if (ev.type === "response.failed" || ev.type === "error") return { error: "Could not generate a summary." };
        } catch { /* partial */ }
      }
    }
    if (refused || !text.trim()) return { error: "The assistant couldn't answer that question." };
    return { answer: text.trim() };
  });
