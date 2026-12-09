import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";

interface PakWheelsTopic {
  id?: number;
  title?: string;
  slug?: string;
  created_at?: string;
}

interface PakWheelsPost {
  id?: number;
  username?: string;
  blurb?: string;
  topic_id?: number;
  created_at?: string;
}

interface PakWheelsSearchResponse {
  topics?: PakWheelsTopic[];
  posts?: PakWheelsPost[];
}

export function parsePakWheelsSearch(json: unknown): RawSignalInput[] {
  const data = json as PakWheelsSearchResponse | null | undefined;
  const topics = new Map<number, PakWheelsTopic>();
  for (const t of data?.topics ?? []) {
    if (typeof t.id === "number") {
      topics.set(t.id, t);
    }
  }

  const signals: RawSignalInput[] = [];
  for (const post of data?.posts ?? []) {
    if (!post.id || !post.topic_id) continue;
    const topic = topics.get(post.topic_id);
    const slug = topic?.slug ?? "topic";
    const url = `https://www.pakwheels.com/forums/t/${slug}/${post.topic_id}`;

    signals.push({
      source: "pakwheels",
      externalId: `pw_${post.id}`,
      url,
      authorHandle: post.username ?? "pakwheels-member",
      title: topic?.title ?? "PakWheels Forum Post",
      body: post.blurb ?? "",
      publishedAt:
        post.created_at ?? topic?.created_at ?? new Date().toISOString(),
    });
  }

  return signals;
}

export const pakwheelsConnector: SourceConnector = {
  name: "pakwheels",
  label: "PakWheels Forums (Open-Source)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords }): Promise<ConnectorFetchResult> {
    const cleaned = keywords.map((k) => k.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      return { status: "skipped", signals: [], reason: "No keywords provided" };
    }

    const q = cleaned.slice(0, 3).join(" ");
    try {
      const url = `https://www.pakwheels.com/forums/search.json?q=${encodeURIComponent(
        q
      )}`;
      const res = await fetch(url, {
        headers: {
          "User-Agent": "PakistanBuyerRadar/1.0 (open-source forum reader)",
        },
      });

      if (!res.ok) {
        return {
          status: "error",
          signals: [],
          reason: `PakWheels HTTP ${res.status}`,
        };
      }

      const json = await res.json();
      const signals = parsePakWheelsSearch(json);
      return { status: "success", signals };
    } catch (err) {
      return {
        status: "error",
        signals: [],
        reason: err instanceof Error ? err.message : "PakWheels fetch failed",
      };
    }
  },
};
