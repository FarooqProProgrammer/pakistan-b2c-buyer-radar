"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCircle2, AlertCircle } from "lucide-react";
import { Nav } from "@/components/Nav";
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

export default function SettingsPage() {
  const [connectors, setConnectors] = useState<ConnectorStatus[]>([]);
  const [jobRuns, setJobRuns] = useState<JobRunRow[]>([]);
  const [telegramTarget, setTelegramTarget] = useState("");
  const [telegramMinScore, setTelegramMinScore] = useState(70);
  const [telegramEnabled, setTelegramEnabled] = useState(true);

  const [webhookTarget, setWebhookTarget] = useState("");
  const [webhookMinScore, setWebhookMinScore] = useState(70);
  const [webhookEnabled, setWebhookEnabled] = useState(true);

  const [feedback, setFeedback] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    const res = await fetch("/api/settings");
    if (!res.ok) return;
    const data = await res.json();
    setConnectors(data.connectors ?? []);
    setJobRuns(data.jobRuns ?? []);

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

  return (
    <Nav>
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Sources & Alerts
          </h1>
          <p className="text-sm text-muted-foreground">
            Monitor open-source and optional API connectors, alert channels,
            and background job runs.
          </p>
        </div>

        {/* Connectors Grid (Mobbin Rox / LangChain Integrations style) */}
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground">
            Data sources
          </h2>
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
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  {c.name === "reddit" || c.name === "public_web"
                    ? "Open-source / zero-key connector ready out of the box."
                    : "Optional connector — configure API key in .env to enable."}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Alert Channels */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">
              Alert channels
            </h2>
            <Button size="sm" variant="outline" onClick={sendTestAlert}>
              <Bell className="mr-1.5 size-3.5" />
              Send Test Alert
            </Button>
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
      </div>
    </Nav>
  );
}
