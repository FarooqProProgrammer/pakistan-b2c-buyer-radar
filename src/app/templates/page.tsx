"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Plus, Trash2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface TemplateRow {
  id: number;
  name: string;
  language: string;
  body: string;
}

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("English");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [stats, setStats] = useState<
    Record<number, { sent: number; won: number; winRatePct: number }>
  >({});

  const loadTemplates = useCallback(async () => {
    const [res, statsRes] = await Promise.all([
      fetch("/api/templates"),
      fetch("/api/analytics"),
    ]);
    if (res.ok) {
      const data = await res.json();
      setTemplates(data.templates ?? []);
    }
    if (statsRes.ok) {
      const a = await statsRes.json();
      const map: Record<number, { sent: number; won: number; winRatePct: number }> = {};
      for (const t of a.byTemplate ?? []) map[t.templateId] = t;
      setStats(map);
    }
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !body.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), language, body: body.trim() }),
      });
      if (res.ok) {
        setName("");
        setBody("");
        await loadTemplates();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    const res = await fetch(`/api/templates?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      setTemplates((prev) => prev.filter((t) => t.id !== id));
    }
  }

  async function handleCopy(tpl: TemplateRow) {
    await navigator.clipboard.writeText(tpl.body);
    setCopiedId(tpl.id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <Nav>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Reply Templates
          </h1>
          <p className="text-sm text-muted-foreground">
            Reusable English and Roman Urdu outreach scripts for manual B2C
            replies
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">New Template</CardTitle>
              <CardDescription>
                Use placeholders like {"{{product}}"} and {"{{city}}"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="tpl-name">Template Name</Label>
                  <Input
                    id="tpl-name"
                    placeholder="e.g. Lahore Same-Day COD"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Language</Label>
                  <Select
                    value={language}
                    onValueChange={(v) => setLanguage(v ?? "English")}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="English">English</SelectItem>
                      <SelectItem value="Roman Urdu">Roman Urdu</SelectItem>
                      <SelectItem value="Bilingual">Bilingual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tpl-body">Reply Script</Label>
                  <Textarea
                    id="tpl-body"
                    rows={4}
                    placeholder="Assalam-o-Alaikum! We have {{product}} in stock with COD in {{city}}..."
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={saving}>
                  <Plus className="mr-1.5 size-4" />
                  {saving ? "Saving..." : "Save Template"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-4 lg:col-span-3">
            {templates.map((tpl) => (
              <Card key={tpl.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{tpl.name}</CardTitle>
                    <div className="flex items-center gap-2">
                      {stats[tpl.id]?.sent ? (
                        <Badge variant="outline" className="tabular-nums">
                          Used {stats[tpl.id].sent} · won {stats[tpl.id].won} (
                          {stats[tpl.id].winRatePct}%)
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground">
                          Not used yet
                        </Badge>
                      )}
                      <Badge variant="secondary">{tpl.language}</Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {tpl.body}
                  </p>
                  <div className="flex items-center justify-between">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCopy(tpl)}
                    >
                      {copiedId === tpl.id ? (
                        <>
                          <Check className="mr-1.5 size-3.5" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="mr-1.5 size-3.5" />
                          Copy Script
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(tpl.id)}
                    >
                      <Trash2 className="mr-1.5 size-3.5" />
                      Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </Nav>
  );
}
