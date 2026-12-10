import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";

const ZERNIO_API = "https://zernio.com/api/v1";

interface ZernioAccount {
  _id?: string;
  id?: string;
  platform?: string;
  username?: string;
  isActive?: boolean;
}

interface ZernioPost {
  id?: string;
  _id?: string;
  platformPostId?: string;
  platform?: string;
  content?: string;
  title?: string;
  caption?: string;
  text?: string;
  platformPostUrl?: string;
  url?: string;
  permalink?: string;
  createdTime?: string;
  createdAt?: string;
  commentCount?: number;
}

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
  url?: string;
  createdAt?: string;
  createdTime?: string;
  replies?: ZernioCommentItem[];
}

function authHeaders(apiKey: string): HeadersInit {
  return {
    Authorization: `Bearer ${apiKey}`,
    Accept: "application/json",
  };
}

function envInt(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

function platformFilter(): Set<string> | null {
  const raw = process.env.ZERNIO_PLATFORMS?.trim();
  if (!raw) return new Set(["tiktok"]); // default: TikTok (connected account)
  if (raw === "*" || raw.toLowerCase() === "all") return null;
  return new Set(
    raw
      .split(/[,\s]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

function accountIdOf(a: ZernioAccount): string | undefined {
  return a._id ?? a.id;
}

function postIdOf(p: ZernioPost): string | undefined {
  return p.platformPostId ?? p.id ?? p._id;
}

function postBody(p: ZernioPost): string {
  return (p.content ?? p.caption ?? p.text ?? p.title ?? "").trim();
}

function postUrlOf(p: ZernioPost, username?: string): string {
  return (
    p.platformPostUrl ??
    p.url ??
    p.permalink ??
    (username && postIdOf(p)
      ? `https://www.tiktok.com/@${username}/video/${postIdOf(p)}`
      : "https://zernio.com/dashboard/inbox")
  );
}

/** Maps Zernio comment objects (webhook or thread API) into radar signals. */
export function parseZernioComments(
  json: unknown,
  defaults?: { platform?: string; postUrl?: string; postTitle?: string }
): RawSignalInput[] {
  const payload = json as
    | {
        data?: ZernioCommentItem[];
        comments?: ZernioCommentItem[];
      }
    | null
    | undefined;
  const items = payload?.comments ?? payload?.data ?? [];
  const signals: RawSignalInput[] = [];

  const push = (item: ZernioCommentItem, platformHint?: string) => {
    const id = item.id ?? item._id ?? item.commentId;
    const text = (item.text ?? item.message ?? item.content ?? "").trim();
    if (!id || !text) return;

    const handle =
      item.authorUsername ??
      item.username ??
      item.from?.username ??
      item.authorName ??
      item.from?.name ??
      "zernio-user";
    const platform =
      item.platform ?? platformHint ?? defaults?.platform ?? "";
    const platformPrefix = platform ? `[${platform}] ` : "";
    const url =
      item.postUrl ??
      item.permalink ??
      item.url ??
      defaults?.postUrl ??
      `https://zernio.com/dashboard/inbox`;

    signals.push({
      source: "zernio",
      externalId: `zernio_${id}`,
      url,
      authorHandle: handle.startsWith("@") ? handle : `@${handle}`,
      title: item.postTitle
        ? `${platformPrefix}${item.postTitle}`
        : defaults?.postTitle
          ? `${platformPrefix}${defaults.postTitle}`
          : `${platformPrefix}Comment from @${handle.replace(/^@/, "")}`,
      body: text,
      publishedAt:
        item.createdAt ?? item.createdTime ?? new Date().toISOString(),
    });

    for (const reply of item.replies ?? []) {
      push(reply, platform || platformHint);
    }
  };

  for (const item of items) push(item);
  return signals;
}

async function listAccounts(apiKey: string): Promise<ZernioAccount[]> {
  const res = await fetch(`${ZERNIO_API}/accounts`, {
    headers: authHeaders(apiKey),
  });
  if (!res.ok) throw new Error(`Zernio accounts HTTP ${res.status}`);
  const json = (await res.json()) as {
    accounts?: ZernioAccount[];
    data?: ZernioAccount[];
  };
  return json.accounts ?? json.data ?? [];
}

async function listAccountPosts(
  apiKey: string,
  accountId: string,
  limit: number
): Promise<ZernioPost[]> {
  const url = new URL(`${ZERNIO_API}/accounts/${accountId}/posts`);
  url.searchParams.set("limit", String(limit));
  const res = await fetch(url, { headers: authHeaders(apiKey) });
  if (!res.ok) throw new Error(`Zernio posts HTTP ${res.status}`);
  const json = (await res.json()) as {
    data?: ZernioPost[];
    posts?: ZernioPost[];
  };
  return json.data ?? json.posts ?? [];
}

async function listInboxCommentedPosts(
  apiKey: string,
  limit: number
): Promise<ZernioPost[]> {
  const url = new URL(`${ZERNIO_API}/inbox/comments`);
  url.searchParams.set("limit", String(limit));
  const platforms = platformFilter();
  if (platforms?.size === 1) {
    url.searchParams.set("platforms", [...platforms][0]);
  }
  const res = await fetch(url, { headers: authHeaders(apiKey) });
  if (!res.ok) throw new Error(`Zernio inbox posts HTTP ${res.status}`);
  const json = (await res.json()) as { data?: ZernioPost[] };
  return json.data ?? [];
}

async function fetchPostComments(
  apiKey: string,
  postId: string,
  accountId: string,
  limit: number
): Promise<ZernioCommentItem[]> {
  const url = new URL(`${ZERNIO_API}/inbox/comments/${encodeURIComponent(postId)}`);
  url.searchParams.set("accountId", accountId);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("view", "summary");
  const res = await fetch(url, { headers: authHeaders(apiKey) });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    comments?: ZernioCommentItem[];
    data?: ZernioCommentItem[];
  };
  return json.comments ?? json.data ?? [];
}

function mergePosts(a: ZernioPost[], b: ZernioPost[]): ZernioPost[] {
  const out: ZernioPost[] = [];
  const seen = new Set<string>();
  for (const p of [...a, ...b]) {
    const id = postIdOf(p);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(p);
  }
  return out;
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

    const maxPosts = envInt("ZERNIO_MAX_POSTS", 10);
    const maxComments = envInt("ZERNIO_MAX_COMMENTS", 25);
    const platforms = platformFilter();

    try {
      const accounts = (await listAccounts(apiKey)).filter((a) => {
        if (a.isActive === false) return false;
        if (!accountIdOf(a)) return false;
        if (!platforms) return true;
        return platforms.has((a.platform ?? "").toLowerCase());
      });

      if (accounts.length === 0) {
        return {
          status: "skipped",
          signals: [],
          reason: "No matching Zernio accounts (check TikTok connection / ZERNIO_PLATFORMS)",
        };
      }

      const inboxPosts = await listInboxCommentedPosts(apiKey, maxPosts);
      const signals: RawSignalInput[] = [];
      const seenComment = new Set<string>();

      for (const account of accounts) {
        const accountId = accountIdOf(account)!;
        const username = account.username;
        const accountPosts = await listAccountPosts(apiKey, accountId, maxPosts);
        const posts = mergePosts(
          inboxPosts.filter(
            (p) =>
              !p.platform ||
              !platforms ||
              platforms.has(p.platform.toLowerCase())
          ),
          accountPosts
        ).slice(0, maxPosts);

        for (const post of posts) {
          const postId = postIdOf(post);
          if (!postId) continue;
          const comments = await fetchPostComments(
            apiKey,
            postId,
            accountId,
            maxComments
          );
          const title =
            postBody(post).slice(0, 120) ||
            `TikTok @${username ?? "user"}`;
          const url = postUrlOf(post, username);
          const parsed = parseZernioComments(
            { comments },
            {
              platform: post.platform ?? account.platform ?? "tiktok",
              postUrl: url,
              postTitle: title,
            }
          );
          for (const sig of parsed) {
            if (seenComment.has(sig.externalId)) continue;
            seenComment.add(sig.externalId);
            signals.push(sig);
          }
        }
      }

      return { status: "success", signals };
    } catch (err) {
      return {
        status: "error",
        signals: [],
        reason: err instanceof Error ? err.message : "Zernio fetch failed",
      };
    }
  },
};
