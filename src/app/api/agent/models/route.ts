import { NextResponse } from "next/server";

export async function GET() {
  const baseUrl =
    process.env.OPENAI_BASE_URL?.trim() || "http://127.0.0.1:3425/v1";
  const apiKey = process.env.OPENAI_API_KEY?.trim() || "magpie";
  const defaultModel = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

  try {
    const res = await fetch(`${baseUrl}/models`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      return NextResponse.json({
        models: [defaultModel],
        defaultModel,
        baseUrl,
        reachable: false,
      });
    }

    const json = (await res.json()) as {
      data?: Array<{ id?: string }>;
    };
    const ids = (json.data ?? [])
      .map((m) => m.id?.trim())
      .filter((id): id is string => Boolean(id));

    const models = ids.length > 0 ? Array.from(new Set(ids)) : [defaultModel];
    return NextResponse.json({
      models,
      defaultModel: models.includes(defaultModel) ? defaultModel : models[0],
      baseUrl,
      reachable: true,
    });
  } catch {
    return NextResponse.json({
      models: [defaultModel],
      defaultModel,
      baseUrl,
      reachable: false,
    });
  }
}
