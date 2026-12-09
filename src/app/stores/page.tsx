"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Plus, Store, Trash2 } from "lucide-react";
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

interface StoreProfileRow {
  id: number;
  name: string;
  tone: string;
  codTerms: string;
  storeUrl: string;
  objectionHandler: string;
  isDefault: boolean;
}

export default function StoresPage() {
  const [stores, setStores] = useState<StoreProfileRow[]>([]);
  const [name, setName] = useState("");
  const [tone, setTone] = useState("Bilingual");
  const [codTerms, setCodTerms] = useState(
    "Cash on Delivery across Pakistan, 24h in Lahore & Karachi"
  );
  const [storeUrl, setStoreUrl] = useState("");
  const [objectionHandler, setObjectionHandler] = useState(
    "100% original sealed with 7-day replacement warranty"
  );
  const [saving, setSaving] = useState(false);

  const loadStores = useCallback(async () => {
    const res = await fetch("/api/stores");
    if (res.ok) {
      const data = await res.json();
      setStores(data.stores ?? []);
    }
  }, []);

  useEffect(() => {
    loadStores();
  }, [loadStores]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/stores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          tone,
          codTerms: codTerms.trim(),
          storeUrl: storeUrl.trim(),
          objectionHandler: objectionHandler.trim(),
          isDefault: stores.length === 0,
        }),
      });
      if (res.ok) {
        setName("");
        setStoreUrl("");
        await loadStores();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSetDefault(id: number) {
    const res = await fetch("/api/stores", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) await loadStores();
  }

  async function handleDelete(id: number) {
    const res = await fetch(`/api/stores?id=${id}`, { method: "DELETE" });
    if (res.ok) await loadStores();
  }

  return (
    <Nav>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Store Blueprints
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure your brand persona, COD terms, and objection handlers for
            personalized AI reply drafting
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Add Store Workspace</CardTitle>
              <CardDescription>
                The active default store is injected into AI reply drafts
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="st-name">Store Name</Label>
                  <Input
                    id="st-name"
                    placeholder="e.g. TechZone Lahore"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Reply Tone</Label>
                  <Select
                    value={tone}
                    onValueChange={(v) => setTone(v ?? "Bilingual")}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Bilingual">
                        Bilingual (English + Roman Urdu)
                      </SelectItem>
                      <SelectItem value="English">English</SelectItem>
                      <SelectItem value="Roman Urdu">Roman Urdu</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="st-cod">COD & Delivery Terms</Label>
                  <Input
                    id="st-cod"
                    value={codTerms}
                    onChange={(e) => setCodTerms(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="st-url">Store / WhatsApp Link</Label>
                  <Input
                    id="st-url"
                    placeholder="https://yourstore.pk"
                    value={storeUrl}
                    onChange={(e) => setStoreUrl(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="st-obj">Trust / Objection Handler</Label>
                  <Textarea
                    id="st-obj"
                    rows={2}
                    value={objectionHandler}
                    onChange={(e) => setObjectionHandler(e.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={saving}>
                  <Plus className="mr-1.5 size-4" />
                  {saving ? "Saving..." : "Save Store Blueprint"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-4 lg:col-span-3">
            {stores.map((st) => (
              <Card key={st.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Store className="size-4 text-muted-foreground" />
                      <CardTitle className="text-base">{st.name}</CardTitle>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{st.tone}</Badge>
                      {st.isDefault && (
                        <Badge variant="default" className="gap-1">
                          <CheckCircle2 className="size-3" />
                          Active Default
                        </Badge>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="space-y-1 text-muted-foreground">
                    <p>
                      <strong className="text-foreground">COD:</strong>{" "}
                      {st.codTerms}
                    </p>
                    <p>
                      <strong className="text-foreground">Guarantee:</strong>{" "}
                      {st.objectionHandler}
                    </p>
                    {st.storeUrl && (
                      <p>
                        <strong className="text-foreground">Link:</strong>{" "}
                        {st.storeUrl}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    {!st.isDefault ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleSetDefault(st.id)}
                      >
                        Set as Active Default
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Used for new AI reply drafts
                      </span>
                    )}
                    {stores.length > 1 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDelete(st.id)}
                      >
                        <Trash2 className="mr-1.5 size-3.5" />
                        Delete
                      </Button>
                    )}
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
