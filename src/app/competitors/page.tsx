"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Swords, Trash2 } from "lucide-react";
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

interface CompetitorRow {
  id: number;
  competitorName: string;
  keywordsJson: string;
  isActive: boolean;
}

function parseKeywords(raw: string): string[] {
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

export default function CompetitorsPage() {
  const [competitors, setCompetitors] = useState<CompetitorRow[]>([]);
  const [competitorName, setCompetitorName] = useState("");
  const [keywordsText, setKeywordsText] = useState("");
  const [saving, setSaving] = useState(false);

  const loadCompetitors = useCallback(async () => {
    const res = await fetch("/api/competitors");
    if (res.ok) {
      const data = await res.json();
      setCompetitors(data.competitors ?? []);
    }
  }, []);

  useEffect(() => {
    loadCompetitors();
  }, [loadCompetitors]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const keywords = keywordsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!competitorName.trim() || keywords.length === 0) return;

    setSaving(true);
    try {
      const res = await fetch("/api/competitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          competitorName: competitorName.trim(),
          keywords,
        }),
      });
      if (res.ok) {
        setCompetitorName("");
        setKeywordsText("");
        await loadCompetitors();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    const res = await fetch(`/api/competitors?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      setCompetitors((prev) => prev.filter((c) => c.id !== id));
    }
  }

  return (
    <Nav>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Competitor Radar
          </h1>
          <p className="text-sm text-muted-foreground">
            Track public buyer complaints, stockouts, and alternative requests
            mentioning Pakistani competitors
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Add Competitor Monitor</CardTitle>
              <CardDescription>
                Spot frustrated shoppers looking for alternatives
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="comp-name">Competitor Name</Label>
                  <Input
                    id="comp-name"
                    placeholder="e.g. PriceOye, Daraz, Telemart"
                    value={competitorName}
                    onChange={(e) => setCompetitorName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="comp-kw">
                    Trigger Phrases (comma-separated)
                  </Label>
                  <Input
                    id="comp-kw"
                    placeholder="out of stock, cancelled order, alternative"
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={saving}>
                  <Plus className="mr-1.5 size-4" />
                  {saving ? "Adding..." : "Add Monitor"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-4 lg:col-span-3">
            {competitors.map((comp) => (
              <Card key={comp.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Swords className="size-4 text-muted-foreground" />
                      <CardTitle className="text-base">
                        {comp.competitorName}
                      </CardTitle>
                    </div>
                    <Badge variant="default">Active</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {parseKeywords(comp.keywordsJson).map((kw) => (
                      <Badge key={kw} variant="secondary">
                        {kw}
                      </Badge>
                    ))}
                  </div>
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(comp.id)}
                    >
                      <Trash2 className="mr-1.5 size-3.5" />
                      Remove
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
