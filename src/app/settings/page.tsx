"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCircle2, AlertCircle, Gauge, Plug, Plus, RefreshCw, ShieldBan, Trash2 } from "lucide-react";
import type { PaidSearchStatus } from "@/connectors/paid-search";
import { SOURCE_LABELS } from "@/lib/sources";
import { Nav } from "@/components/Nav";
import { HealthDot, type SourceHealthItem } from "@/components/lead-ui";
import { PageHeader } from "@/components/PageHeader";
import { DriveCard } from "@/components/DriveCard";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface ConnectorStatus {
  name: string;
  configured: boolean;
  label: string;
}

interface JobRunRow {
  id: number;
  watchlistId: number | null;
  source: string;
  status: string;
  signalsFound: number;
  errorMessage: string | null;
  startedAt: string;
}

interface AlertConfigRow {
  id: number;
  channel: string;
  target: string;
  minScore: number;
  isEnabled: boolean;
}

interface LeadStats {
  bySource: Array<{ source: string; total: number; won: number }>;
  byCity: Array<{ city: string; total: number; won: number }>;
}

interface SuppressionRow {
  id: number;
  ruleType: string;
  pattern: string;
  reason: string;
}

interface McpServerRow {
  id: number;
  name: string;
  transport: string;
  url: string;
  command: string;
  argsJson: string;
  headersJson: string;
  envJson: string;
  isEnabled: boolean;
  lastStatus: string;
  lastError: string | null;
  toolsCount: number;
  lastCheckedAt: string | null;
}

export default function SettingsPage() {
  const [connectors, setConnectors] = useState<ConnectorStatus[]>([]);
  const [jobRuns, setJobRuns] = useState<JobRunRow[]>([]);
  const [health, setHealth] = useState<Record<string, SourceHealthItem>>({});
  const [paidSearch, setPaidSearch] = useState<PaidSearchStatus | null>(null);
  const [inngestMode, setInngestMode] = useState<string>("inline_fallback");
  const [leadStats, setLeadStats] = useState<LeadStats>({
    bySource: [],
    byCity: [],
  });
  const [telegramTarget, setTelegramTarget] = useState("");
  const [telegramMinScore, setTelegramMinScore] = useState(70);
  const [telegramEnabled, setTelegramEnabled] = useState(true);

  const [webhookTarget, setWebhookTarget] = useState("");
  const [webhookMinScore, setWebhookMinScore] = useState(70);
  const [webhookEnabled, setWebhookEnabled] = useState(true);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [suppressions, setSuppressions] = useState<SuppressionRow[]>([]);
  const [ruleType, setRuleType] = useState("keyword");
  const [rulePattern, setRulePattern] = useState("");
  const [ruleReason, setRuleReason] = useState("");

  const [mcpServers, setMcpServers] = useState<McpServerRow[]>([]);
  const [mcpName, setMcpName] = useState("");
  const [mcpTransport, setMcpTransport] = useState<"http" | "sse" | "stdio">("http");
  const [mcpUrl, setMcpUrl] = useState("");
  const [mcpCommand, setMcpCommand] = useState("");
  const [mcpArgs, setMcpArgs] = useState("");
  const [mcpHeaders, setMcpHeaders] = useState("");
  const [mcpTestingId, setMcpTestingId] = useState<number | null>(null);
  const [mcpToolsPreview, setMcpToolsPreview] = useState<Record<number, string[]>>({});

  const loadSettings = useCallback(async () => {
    const res = await fetch("/api/settings");
    if (!res.ok) return;
    const data = await res.json();
    setConnectors(data.connectors ?? []);
    setJobRuns(data.jobRuns ?? []);
    setPaidSearch(data.paidSearch ?? null);
    if (data.inngestMode) setInngestMode(data.inngestMode);
    if (data.leadStats) setLeadStats(data.leadStats);

    const healthRes = await fetch("/api/health");
    if (healthRes.ok) {
      const h = await healthRes.json();
      const map: Record<string, SourceHealthItem> = {};
      for (const item of h.sources ?? []) map[item.source] = item;
      setHealth(map);
    }

    const supRes = await fetch("/api/suppressions");
    if (supRes.ok) {
      const supData = await supRes.json();
      setSuppressions(supData.rules ?? []);
    }

    const mcpRes = await fetch("/api/mcp-servers");
    if (mcpRes.ok) {
      const mcpData = await mcpRes.json();
      setMcpServers(mcpData.mcpServers ?? []);
    }

    const configs = (data.alertConfigs ?? []) as AlertConfigRow[];
    const tg = configs.find((c) => c.channel === "telegram");
    if (tg) {
      setTelegramTarget(tg.target);
      setTelegramMinScore(tg.minScore);
      setTelegramEnabled(tg.isEnabled);
    }
    const wh = configs.find((c) => c.channel === "webhook");
    if (wh) {
      setWebhookTarget(wh.target);
      setWebhookMinScore(wh.minScore);
      setWebhookEnabled(wh.isEnabled);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function saveAlertConfig(channel: "telegram" | "webhook") {
    setFeedback(null);
    const payload =
      channel === "telegram"
        ? {
            channel,
            target: telegramTarget,
            minScore: telegramMinScore,
            isEnabled: telegramEnabled,
          }
        : {
            channel,
            target: webhookTarget,
            minScore: webhookMinScore,
            isEnabled: webhookEnabled,
          };

    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      setFeedback(`Saved ${channel} alert configuration.`);
      await loadSettings();
    } else {
      const err = await res.json();
      setFeedback(err.error ?? "Failed to save configuration.");
    }
  }

  async function handleAddSuppression(e: React.FormEvent) {
    e.preventDefault();
    if (!rulePattern.trim()) return;
    const res = await fetch("/api/suppressions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ruleType,
        pattern: rulePattern.trim(),
        reason: ruleReason.trim(),
      }),
    });
    if (res.ok) {
      setRulePattern("");
      setRuleReason("");
      await loadSettings();
    }
  }

  async function handleDeleteSuppression(id: number) {
    const res = await fetch(`/api/suppressions?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      setSuppressions((prev) => prev.filter((s) => s.id !== id));
    }
  }

  async function handleAddMcpServer(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const payload =
      mcpTransport === "stdio"
        ? {
            name: mcpName.trim(),
            transport: mcpTransport,
            command: mcpCommand.trim(),
            args: mcpArgs.trim(),
            env: mcpHeaders.trim() || undefined,
          }
        : {
            name: mcpName.trim(),
            transport: mcpTransport,
            url: mcpUrl.trim(),
            headers: mcpHeaders.trim() || undefined,
          };

    const res = await fetch("/api/mcp-servers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) {
      setMcpName("");
      setMcpUrl("");
      setMcpCommand("");
      setMcpArgs("");
      setMcpHeaders("");
      setFeedback(`Added MCP server "${data.mcpServer.name}".`);
      await loadSettings();
    } else {
      setFeedback(data.error ?? "Failed to add MCP server.");
    }
  }

  async function handleToggleMcpServer(server: McpServerRow, checked: boolean) {
    const res = await fetch(`/api/mcp-servers/${server.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isEnabled: checked }),
    });
    if (res.ok) {
      const data = await res.json();
      setMcpServers((prev) =>
        prev.map((s) => (s.id === server.id ? data.mcpServer : s))
      );
    }
  }

  async function handleTestMcpServer(id: number) {
    setMcpTestingId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/mcp-servers/${id}/test`, { method: "POST" });
      const data = await res.json();
      if (data.mcpServer) {
        setMcpServers((prev) =>
          prev.map((s) => (s.id === id ? data.mcpServer : s))
        );
      }
      if (data.ok) {
        const names = (data.tools ?? []).map((t: { name: string }) => t.name);
        setMcpToolsPreview((prev) => ({ ...prev, [id]: names }));
        setFeedback(
          `MCP server connected — ${names.length} tool${names.length === 1 ? "" : "s"} discovered.`
        );
      } else {
        setFeedback(data.error ?? "MCP server connection failed.");
      }
    } finally {
      setMcpTestingId(null);
    }
  }

  async function handleDeleteMcpServer(id: number) {
    const res = await fetch(`/api/mcp-servers/${id}`, { method: "DELETE" });
    if (res.ok) {
      setMcpServers((prev) => prev.filter((s) => s.id !== id));
    }
  }

  async function sendTestAlert() {
    setFeedback(null);
    const res = await fetch("/api/settings/test-alert", { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      setFeedback(
        `Test alert finished: ${data.sent} sent, ${data.failed} failed.`
      );
    } else {
      setFeedback(data.error ?? "Failed to send test alert.");
    }
  }

  async function sendDailyDigestNow() {
    setFeedback(null);
    const res = await fetch("/api/settings/digest", { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      setFeedback(
        `Daily digest sent: ${data.sent} delivered, ${data.failed} failed (${data.summary?.totalLeads ?? 0} leads).`
      );
    } else {
      setFeedback("Failed to send daily digest.");
    }
  }

  return (
    <Nav>
      <div className="space-y-8">
        <PageHeader
          title="Sources & Alerts"
          description="Monitor open-source and optional API connectors, alert channels, and background job runs"
          actions={
            <Badge
              variant={inngestMode === "inngest" ? "default" : "secondary"}
              className="font-mono text-[11px]"
            >
              {inngestMode === "inngest"
                ? "Inngest Cron Active"
                : "Inline Fallback Mode"}
            </Badge>
          }
        />

        <DriveCard />

        {/* Connectors Grid (Mobbin Rox / LangChain Integrations style) */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-muted-foreground">
              Data sources
            </h2>
            <Badge variant={inngestMode === "inngest" ? "default" : "secondary"}>
              Scheduler:{" "}
              {inngestMode === "inngest"
                ? "Inngest Cron Active"
                : "Inline Fallback Mode"}
            </Badge>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {connectors.map((c) => (
              <Card key={c.name}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                  <div>
                    <CardTitle className="text-base">{c.label}</CardTitle>
                    <CardDescription className="font-mono text-xs">
                      {c.name}
                    </CardDescription>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                  {c.configured && (
                    <HealthDot status={health[c.name]?.status ?? "idle"} />
                  )}
                  <Badge
                    variant={c.configured ? "default" : "secondary"}
                    className="gap-1"
                  >
                    {c.configured ? (
                      <>
                        <CheckCircle2 className="size-3" />
                        Connected
                      </>
                    ) : (
                      <>
                        <AlertCircle className="size-3" />
                        Missing env key
                      </>
                    )}
                  </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-1 text-xs text-muted-foreground">
                  {health[c.name]?.status === "down" && (
                    <p className="text-destructive">
                      Last run failed: {health[c.name].lastError ?? "unknown error"}
                    </p>
                  )}
                  {health[c.name]?.status === "degraded" && (
                    <p className="text-amber-600 dark:text-amber-400">
                      Returned nothing for {health[c.name].consecutiveEmpty} runs.
                      The scraper may be broken.
                    </p>
                  )}
                  {c.name === "serpapi" || c.name === "youtube"
                    ? "Optional connector — configure API key in .env to enable."
                    : "Free real-time open-source connector ready out of the box."}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Free-tier search API status */}
        {paidSearch && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="size-4 text-muted-foreground" />
                <h2 className="text-sm font-medium text-muted-foreground">
                  Search API quota (free tiers)
                </h2>
              </div>
              <Badge variant="secondary" className="font-mono text-[11px]">
                Cap: {paidSearch.dailyLimit} calls / provider / day
              </Badge>
            </div>
            <Card>
              <CardContent className="space-y-4 pt-6">
                {!paidSearch.providers.some((p) => p.configured) && (
                  <p className="text-xs text-muted-foreground">
                    No search API key is set, so LinkedIn and Upwork use free
                    scraping only. Add <span className="font-mono">SERPER_API_KEY</span>{" "}
                    (or Brave / Tavily / Google CSE) to <span className="font-mono">.env</span>{" "}
                    and restart for more reliable results.
                  </p>
                )}
                <div className="space-y-3">
                  {paidSearch.providers.map((p) => {
                    const pct = Math.min(
                      100,
                      Math.round((p.usedToday / Math.max(1, p.dailyLimit)) * 100)
                    );
                    return (
                      <div key={p.name} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">{p.label}</span>
                            {p.order !== null && (
                              <span className="font-mono text-[11px] text-muted-foreground">
                                #{p.order} in fallback order
                              </span>
                            )}
                          </div>
                          <Badge
                            variant={p.configured ? "default" : "secondary"}
                            className="gap-1"
                          >
                            {p.configured ? (
                              <>
                                <CheckCircle2 className="size-3" />
                                Key set
                              </>
                            ) : (
                              <>
                                <AlertCircle className="size-3" />
                                No key
                              </>
                            )}
                          </Badge>
                        </div>
                        {p.configured && (
                          <>
                            <div
                              className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                              role="progressbar"
                              aria-valuenow={p.usedToday}
                              aria-valuemin={0}
                              aria-valuemax={p.dailyLimit}
                              aria-label={`${p.label} calls used today`}
                            >
                              <div
                                className={`h-full rounded-full ${pct >= 90 ? "bg-destructive" : "bg-primary"}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                              <span className="tabular-nums">
                                {p.usedToday} / {p.dailyLimit} calls today
                              </span>
                              <span>
                                {p.lastError
                                  ? `Last error: ${p.lastError}`
                                  : p.lastUsedAt
                                    ? `Last used ${new Date(p.lastUsedAt).toLocaleString()}`
                                    : "Not used yet"}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 border-t pt-3 text-xs text-muted-foreground">
                  <span>Paid search enabled for:</span>
                  {paidSearch.enabledSources.length === 0 ? (
                    <span>no sources</span>
                  ) : paidSearch.enabledSources.includes("*") ? (
                    <Badge variant="secondary">All site-search sources</Badge>
                  ) : (
                    paidSearch.enabledSources.map((s) => (
                      <Badge key={s} variant="secondary">
                        {SOURCE_LABELS[s] ?? s}
                      </Badge>
                    ))
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Counts reset on server restart and are a safety cap, not your
                  provider&apos;s real balance. Check each provider&apos;s dashboard
                  for the actual monthly quota.
                </p>
              </CardContent>
            </Card>
          </section>
        )}

        {/* Alert Channels */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-muted-foreground">
              Alert channels
            </h2>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={sendDailyDigestNow}>
                Send Daily Digest Now
              </Button>
              <Button size="sm" variant="outline" onClick={sendTestAlert}>
                <Bell className="mr-1.5 size-3.5" />
                Send Test Alert
              </Button>
            </div>
          </div>

          {feedback && (
            <Card>
              <CardContent className="py-3 text-sm">{feedback}</CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="pt-6">
              <Tabs defaultValue="telegram">
                <TabsList className="mb-4">
                  <TabsTrigger value="telegram">Telegram Bot</TabsTrigger>
                  <TabsTrigger value="webhook">Webhook URL</TabsTrigger>
                </TabsList>

                <TabsContent value="telegram" className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label>Enable Telegram Alerts</Label>
                    <Switch
                      checked={telegramEnabled}
                      onCheckedChange={(c) => setTelegramEnabled(Boolean(c))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="tg-chat">Telegram Chat ID</Label>
                    <Input
                      id="tg-chat"
                      placeholder="e.g. 123456789"
                      value={telegramTarget}
                      onChange={(e) => setTelegramTarget(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>Minimum Lead Score</Label>
                      <span className="font-mono text-xs text-muted-foreground">
                        {telegramMinScore}
                      </span>
                    </div>
                    <Slider
                      value={[telegramMinScore]}
                      min={0}
                      max={100}
                      step={5}
                      onValueChange={(val) => {
                        const next = Array.isArray(val) ? val[0] : val;
                        if (typeof next === "number") setTelegramMinScore(next);
                      }}
                    />
                  </div>
                  <Button onClick={() => saveAlertConfig("telegram")}>
                    Save Telegram Config
                  </Button>
                </TabsContent>

                <TabsContent value="webhook" className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label>Enable Webhook Alerts</Label>
                    <Switch
                      checked={webhookEnabled}
                      onCheckedChange={(c) => setWebhookEnabled(Boolean(c))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="wh-url">Webhook Endpoint URL</Label>
                    <Input
                      id="wh-url"
                      placeholder="https://hooks.slack.com/services/..."
                      value={webhookTarget}
                      onChange={(e) => setWebhookTarget(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>Minimum Lead Score</Label>
                      <span className="font-mono text-xs text-muted-foreground">
                        {webhookMinScore}
                      </span>
                    </div>
                    <Slider
                      value={[webhookMinScore]}
                      min={0}
                      max={100}
                      step={5}
                      onValueChange={(val) => {
                        const next = Array.isArray(val) ? val[0] : val;
                        if (typeof next === "number") setWebhookMinScore(next);
                      }}
                    />
                  </div>
                  <Button onClick={() => saveAlertConfig("webhook")}>
                    Save Webhook Config
                  </Button>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </section>

        {/* Suppression & Blocklist Rules (from Sellbird Safety Guards) */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <ShieldBan className="size-4 text-muted-foreground" />
            <h2 className="text-sm font-medium text-muted-foreground">
              Suppression & blocklist rules
            </h2>
          </div>
          <Card>
            <CardContent className="space-y-4 pt-6">
              <form
                onSubmit={handleAddSuppression}
                className="grid gap-3 sm:grid-cols-4"
              >
                <Select
                  value={ruleType}
                  onValueChange={(v) => setRuleType(v ?? "keyword")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="keyword">Keyword</SelectItem>
                    <SelectItem value="author">Author Handle</SelectItem>
                    <SelectItem value="domain">Domain / URL</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  placeholder="Pattern (e.g. wholesale_pk)"
                  value={rulePattern}
                  onChange={(e) => setRulePattern(e.target.value)}
                  required
                />
                <Input
                  placeholder="Reason (optional)"
                  value={ruleReason}
                  onChange={(e) => setRuleReason(e.target.value)}
                />
                <Button type="submit">
                  <Plus className="mr-1.5 size-4" />
                  Block Pattern
                </Button>
              </form>

              {suppressions.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No suppression rules configured yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {suppressions.map((r) => (
                    <Badge
                      key={r.id}
                      variant="secondary"
                      className="gap-1.5 py-1 pr-1.5"
                    >
                      <span className="font-mono text-[11px]">
                        {r.ruleType}:
                      </span>
                      <span>{r.pattern}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSuppression(r.id)}
                        className="ml-1 rounded hover:text-destructive"
                        aria-label={`Remove ${r.pattern}`}
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* AI Agent MCP Servers */}
        <section id="mcp" className="space-y-3">
          <div className="flex items-center gap-2">
            <Plug className="size-4 text-muted-foreground" />
            <h2 className="text-sm font-medium text-muted-foreground">
              AI Agent MCP Servers
            </h2>
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Connect external MCP servers to the AI Agent
              </CardTitle>
              <CardDescription>
                Add Streamable HTTP, SSE, or local stdio MCP servers. Enabled
                servers are automatically loaded as tools when chatting with the
                Platform AI Agent.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={handleAddMcpServer}
                className="grid gap-3 sm:grid-cols-2"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="mcp-name">Server Name</Label>
                  <Input
                    id="mcp-name"
                    placeholder="e.g. github, notion, crm"
                    value={mcpName}
                    onChange={(e) => setMcpName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="mcp-transport">Transport</Label>
                  <Select
                    value={mcpTransport}
                    onValueChange={(v) =>
                      setMcpTransport((v as "http" | "sse" | "stdio") || "http")
                    }
                  >
                    <SelectTrigger id="mcp-transport">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="http">Streamable HTTP (http)</SelectItem>
                      <SelectItem value="sse">Server-Sent Events (sse)</SelectItem>
                      <SelectItem value="stdio">Local Command (stdio)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {mcpTransport === "stdio" ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="mcp-command">Command</Label>
                      <Input
                        id="mcp-command"
                        placeholder="e.g. npx or node"
                        value={mcpCommand}
                        onChange={(e) => setMcpCommand(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="mcp-args">Arguments</Label>
                      <Input
                        id="mcp-args"
                        placeholder="e.g. -y @modelcontextprotocol/server-memory"
                        value={mcpArgs}
                        onChange={(e) => setMcpArgs(e.target.value)}
                      />
                    </div>
                  </>
                ) : (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="mcp-url">Server URL</Label>
                    <Input
                      id="mcp-url"
                      placeholder="https://example.com/mcp"
                      value={mcpUrl}
                      onChange={(e) => setMcpUrl(e.target.value)}
                    />
                  </div>
                )}

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="mcp-headers">
                    {mcpTransport === "stdio"
                      ? "Environment JSON (optional)"
                      : "HTTP Headers JSON (optional)"}
                  </Label>
                  <Input
                    id="mcp-headers"
                    placeholder={
                      mcpTransport === "stdio"
                        ? '{"API_KEY": "..."}'
                        : '{"Authorization": "Bearer ..."}'
                    }
                    value={mcpHeaders}
                    onChange={(e) => setMcpHeaders(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <Button type="submit">
                    <Plus className="mr-1.5 size-4" />
                    Add MCP Server
                  </Button>
                </div>
              </form>

              {mcpServers.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No MCP servers configured yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {mcpServers.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-sm">{s.name}</span>
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {s.transport}
                          </Badge>
                          <Badge
                            variant={
                              s.lastStatus === "connected"
                                ? "default"
                                : s.lastStatus === "error"
                                  ? "destructive"
                                  : "secondary"
                            }
                            className="text-[10px]"
                          >
                            {s.lastStatus === "connected"
                              ? `connected (${s.toolsCount} tools)`
                              : s.lastStatus === "error"
                                ? "error"
                                : "untested"}
                          </Badge>
                        </div>
                        <p className="truncate font-mono text-xs text-muted-foreground">
                          {s.transport === "stdio"
                            ? `${s.command} ${(() => {
                                try {
                                  return (JSON.parse(s.argsJson) as string[]).join(" ");
                                } catch {
                                  return "";
                                }
                              })()}`
                            : s.url}
                        </p>
                        {s.lastError && (
                          <p className="text-xs text-destructive">{s.lastError}</p>
                        )}
                        {mcpToolsPreview[s.id]?.length ? (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {mcpToolsPreview[s.id].map((toolName) => (
                              <Badge
                                key={toolName}
                                variant="outline"
                                className="font-mono text-[10px]"
                              >
                                {toolName}
                              </Badge>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <Switch
                          checked={s.isEnabled}
                          onCheckedChange={(checked) =>
                            handleToggleMcpServer(s, checked)
                          }
                          aria-label={`Toggle ${s.name}`}
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={mcpTestingId === s.id}
                          onClick={() => handleTestMcpServer(s.id)}
                        >
                          <RefreshCw
                            className={`mr-1.5 size-3.5 ${
                              mcpTestingId === s.id ? "animate-spin" : ""
                            }`}
                          />
                          Test
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => handleDeleteMcpServer(s.id)}
                          aria-label={`Delete ${s.name}`}
                        >
                          <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Recent Job Runs Table */}
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground">
            Recent job runs
          </h2>
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Source</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Signals Found</TableHead>
                    <TableHead>Started At</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {jobRuns.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="text-center text-muted-foreground"
                      >
                        No poll runs recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    jobRuns.map((run) => (
                      <TableRow key={run.id}>
                        <TableCell className="font-mono text-xs">
                          {run.source}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              run.status === "success"
                                ? "default"
                                : run.status === "skipped"
                                  ? "secondary"
                                  : "destructive"
                            }
                          >
                            {run.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{run.signalsFound}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(run.startedAt).toLocaleString()}
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                          {run.errorMessage ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>

        {/* Conversion Breakdown by Source & City */}
        {(leadStats.bySource.length > 0 || leadStats.byCity.length > 0) && (
          <section className="space-y-3">
            <h2 className="text-sm font-medium text-muted-foreground">
              Lead conversion breakdown
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">By Source</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {leadStats.bySource.map((row) => (
                    <div
                      key={row.source}
                      className="flex items-center justify-between text-sm"
                    >
                      <span className="font-mono text-xs">{row.source}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {row.total} leads ({row.won} won)
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">By City</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {leadStats.byCity.map((row) => (
                    <div
                      key={row.city}
                      className="flex items-center justify-between text-sm"
                    >
                      <span>{row.city}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {row.total} leads ({row.won} won)
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </section>
        )}
      </div>
    </Nav>
  );
}
