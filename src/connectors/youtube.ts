import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";

interface YouTubeSearchResponse {
  items?: Array<{
    id?: { videoId?: string };
  }>;
}

interface YouTubeCommentsResponse {
  items?: Array<{
    id?: string;
    snippet?: {
      topLevelComment?: {
        id?: string;
        snippet?: {
          authorDisplayName?: string;
          textDisplay?: string;
          textOriginal?: string;
          publishedAt?: string;
        };
      };
    };
  }>;
}

export const youtubeConnector: SourceConnector = {
  name: "youtube",
  label: "YouTube PK Comments",
  isConfigured() {
    return Boolean(process.env.YOUTUBE_API_KEY?.trim());
  },
  async fetchSignals({ keywords }): Promise<ConnectorFetchResult> {
    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    if (!apiKey) {
      return {
        status: "skipped",
        signals: [],
        reason: "YOUTUBE_API_KEY is not configured",
      };
    }

    const cleaned = keywords.map((k) => k.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      return { status: "skipped", signals: [], reason: "No keywords provided" };
    }

    const q = `${cleaned.slice(0, 3).join(" ")} Pakistan price buy`;
    try {
      const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=id&type=video&regionCode=PK&maxResults=5&q=${encodeURIComponent(
        q
      )}&key=${encodeURIComponent(apiKey)}`;

      const searchRes = await fetch(searchUrl);
      if (!searchRes.ok) {
        return {
          status: "error",
          signals: [],
          reason: `YouTube search HTTP ${searchRes.status}`,
        };
      }

      const searchJson = (await searchRes.json()) as YouTubeSearchResponse;
      const videoIds = (searchJson.items ?? [])
        .map((i) => i.id?.videoId)
        .filter((id): id is string => Boolean(id));

      const signals: RawSignalInput[] = [];

      for (const videoId of videoIds) {
        const commentsUrl = `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${encodeURIComponent(
          videoId
        )}&maxResults=20&order=time&key=${encodeURIComponent(apiKey)}`;

        const cRes = await fetch(commentsUrl);
        if (!cRes.ok) continue;

        const cJson = (await cRes.json()) as YouTubeCommentsResponse;
        for (const thread of cJson.items ?? []) {
          const top = thread.snippet?.topLevelComment;
          const commentId = top?.id ?? thread.id;
          const s = top?.snippet;
          if (!commentId || !s) continue;

          const text = s.textOriginal ?? s.textDisplay ?? "";
          if (!text.trim()) continue;

          signals.push({
            source: "youtube",
            externalId: commentId,
            url: `https://www.youtube.com/watch?v=${videoId}&lc=${commentId}`,
            authorHandle: s.authorDisplayName ?? "youtube-user",
            title: text.slice(0, 120),
            body: text,
            publishedAt: s.publishedAt ?? new Date().toISOString(),
          });
        }
      }

      return { status: "success", signals };
    } catch (err) {
      return {
        status: "error",
        signals: [],
        reason: err instanceof Error ? err.message : "YouTube fetch failed",
      };
    }
  },
};
