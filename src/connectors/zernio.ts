import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";

interface ZernioCommentItem {
  id?: string;
  _id?: string;
  commentId?: string;
  postId?: string;
  platform?: string;
  text?: string;
  message?: string;
  content?: string;
  authorName?: string;
  authorUsername?: string;
  username?: string;
  from?: { name?: string; username?: string };
  postTitle?: string;
  postUrl?: string;
  permalink?: string;
  createdAt?: string;
}

interface ZernioCommentsResponse {
  data?: ZernioCommentItem[];
  comments?: ZernioCommentItem[];
}

export function parseZernioComments(json: unknown): RawSignalInput[] {
  const payload = json as ZernioCommentsResponse | null | undefined;
  const items = payload?.data ?? payload?.comments ?? [];
  const signals: RawSignalInput[] = [];

  for (const item of items) {
    const id = item.id ?? item._id ?? item.commentId;
    const text = (item.text ?? item.message ?? item.content ?? "").trim();
    if (!id || !text) continue;

    const handle =
      item.authorUsername ??
      item.username ??
      item.from?.username ??
      item.authorName ??
      item.from?.name ??
      "zernio-user";
    const platform = item.platform ? `[${item.platform}] ` : "";
    const url =
      item.postUrl ??
      item.permalink ??
      `https://zernio.com/dashboard/inbox`;

    signals.push({
      source: "zernio",
      externalId: `zernio_${id}`,
      url,
      authorHandle: handle.startsWith("@") ? handle : `@${handle}`,
      title: item.postTitle
        ? `${platform}${item.postTitle}`
        : `${platform}Comment from @${handle.replace(/^@/, "")}`,
      body: text,
      publishedAt: item.createdAt ?? new Date().toISOString(),
    });
  }

  return signals;
}

export const zernioConnector: SourceConnector = {
  name: "zernio",
  label: "Zernio Social Inbox (TikTok / IG / FB / X)",
  isConfigured() {
    return Boolean(process.env.ZERNIO_API_KEY?.trim());
  },
  async fetchSignals(): Promise<ConnectorFetchResult> {
    const apiKey = process.env.ZERNIO_API_KEY?.trim();
    if (!apiKey) {
      return {
        status: "skipped",
        signals: [],
        reason: "ZERNIO_API_KEY is not set",
      };
    }

    try {
      const res = await fetch("https://zernio.com/api/v1/inbox/comments", {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
      });
      if (!res.ok) {
        return {
          status: "error",
          signals: [],
          reason: `Zernio API HTTP ${res.status}`,
        };
      }
      const json = await res.json();
      return { status: "success", signals: parseZernioComments(json) };
    } catch (err) {
      return {
        status: "error",
        signals: [],
        reason: err instanceof Error ? err.message : "Zernio fetch failed",
      };
    }
  },
};
