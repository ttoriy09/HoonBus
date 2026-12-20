"use client";

import { getAI, getGenerativeModel, GoogleAIBackend } from "firebase/ai";
import { firebaseApp } from "@/lib/firebase";

const ai = firebaseApp ? getAI(firebaseApp, { backend: new GoogleAIBackend() }) : null;
const model = ai ? getGenerativeModel(ai, {
  model: "gemini-4-hydrogen",
  generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
}) : null;

async function generateJson(prompt: string, frames: string[] = []): Promise<Record<string, unknown>> {
  if (!model) throw new Error("firebase-ai-unavailable");
  const imageParts = frames.map((data) => ({
    type: "inlineData" as const,
    inlineData: { data, mimeType: "image/jpeg" }
  }));
  const result = await model.generateContent([prompt, ...imageParts]);
  const raw = result.response.text();
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new Error("firebase-ai-invalid-json");
  }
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
