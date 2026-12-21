"use client";

import { getAI, getGenerativeModel, GoogleAIBackend } from "firebase/ai";
import { firebaseApp } from "@/lib/firebase";

const ai = firebaseApp ? getAI(firebaseApp, { backend: new GoogleAIBackend() }) : null;
const model = ai ? getGenerativeModel(ai, {
  model: "gemini-4-hydrogen",
  generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
}) : null;

type JsonResult = Record<string, unknown>;

function parseModelJson(raw: string): JsonResult {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(cleaned) as JsonResult; }
  catch { throw new Error("firebase-ai-invalid-json"); }
}

async function generateWithOpenSourceFallback(prompt: string, frames: string[] = []): Promise<JsonResult> {
  const endpoint = process.env.NEXT_PUBLIC_HOONVERSE_OPEN_SOURCE_AI_URL?.trim();
  if (!endpoint) throw new Error("open-source-ai-endpoint-not-configured");
  const modelName = process.env.NEXT_PUBLIC_HOONVERSE_OPEN_SOURCE_AI_MODEL?.trim() || "Qwen/Qwen2.5-VL-7B-Instruct";
  const content: Array<Record<string, unknown>> = [{ type: "text", text: prompt }];
  frames.forEach((data) => content.push({
    type: "image_url",
    image_url: { url: `data:image/jpeg;base64,${data}` }
  }));
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: modelName,
      messages: [{ role: "user", content: frames.length ? content : prompt }],
      temperature: 0.1,
      response_format: { type: "json_object" }
    })
  });
  if (!response.ok) throw new Error(`open-source-ai-http-${response.status}`);
  const payload = await response.json() as { choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }> };
  const message = payload.choices?.[0]?.message?.content;
  const raw = Array.isArray(message) ? message.map((part) => part.text ?? "").join("\n") : message;
  if (typeof raw !== "string" || !raw.trim()) throw new Error("open-source-ai-empty-response");
  return parseModelJson(raw);
}

async function generateJson(prompt: string, frames: string[] = []): Promise<JsonResult> {
  if (model) {
    try {
      const imageParts = frames.map((data) => ({
        type: "inlineData" as const,
        inlineData: { data, mimeType: "image/jpeg" }
      }));
      const result = await model.generateContent([prompt, ...imageParts]);
      return parseModelJson(result.response.text());
    } catch (primaryError) {
      try { return await generateWithOpenSourceFallback(prompt, frames); }
      catch (fallbackError) {
        throw new Error(`ai-providers-unavailable: primary=${primaryError instanceof Error ? primaryError.message : "unknown"}; fallback=${fallbackError instanceof Error ? fallbackError.message : "unknown"}`);
      }
    }
  }
  return generateWithOpenSourceFallback(prompt, frames);
}

export async function chooseThumbnailWithAI(title: string, frames: string[]) {
  if (frames.length < 2 || frames.length > 8) throw new Error("invalid-thumbnail-frames");
  const result = await generateJson(
    `Choose the clearest, most informative and visually appealing representative thumbnail frame for this creator video. Avoid awkward crops and text artifacts. Return JSON only: {"index": integer, "reason": string}. index is zero-based and within the supplied image order. Video title: ${title.slice(0, 80)}`,
    frames
  );
  const index = Number(result.index);
  if (!Number.isInteger(index) || index < 0 || index >= frames.length) throw new Error("invalid-thumbnail-index");
  return { index, reason: String(result.reason ?? "대표 장면으로 적합한 프레임을 선택했습니다.").slice(0, 240) };
}

export async function reviewUploadWithAI(input: {
  title: string;
  description: string;
  category: string;
  frames?: string[];
}) {
  const frames = (input.frames ?? []).slice(0, 5);
  const result = await generateJson(
    `You are a preliminary safety and platform-policy screening assistant for a Korean creator platform. Check title, description and optional video frames for apparent sexual content involving minors, graphic violence, self-harm promotion, harassment, hate, dangerous wrongdoing, scams, or other clearly harmful content. Do NOT determine copyright ownership or legal infringement. Use manual_review for uncertainty, possible third-party copyrighted characters/music/logos, or ambiguous cases. Use reject only for clearly severe policy violations. Return JSON only: {"decision":"approve|manual_review|reject","reason":string,"categories":string[]}. Title: ${input.title.slice(0, 80)}\nCategory: ${input.category.slice(0, 30)}\nDescription: ${input.description.slice(0, 500)}`,
    frames
  );
  const decision = String(result.decision ?? "manual_review");
  return {
    decision: ["approve", "manual_review", "reject"].includes(decision) ? decision : "manual_review",
    reason: String(result.reason ?? "운영자 확인이 필요합니다.").slice(0, 500),
    categories: Array.isArray(result.categories) ? result.categories.slice(0, 8).map((item) => String(item).slice(0, 40)) : [],
    copyrightNote: "AI 사전 점검은 저작권 소유권이나 침해 여부를 확정하지 않습니다."
  };
}
