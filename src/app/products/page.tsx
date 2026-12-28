"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Nav } from "@/components/Nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface Product {
  id: number;
  name: string;
  keywords: string[];
  sellPricePkr: number;
  costPkr: number;
  inStock: boolean;
}

const EMPTY = { name: "", sellPricePkr: "", costPkr: "", keywords: "" };

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/products");
    if (res.ok) setProducts((await res.json()).products);
    else setError("Couldn't load your products. Refresh to try again.");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function request(method: string, body?: unknown, query = "") {
    const res = await fetch(`/api/products${query}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      setError((await res.json().catch(() => null))?.error ?? "Couldn't save. Try again.");
      return false;
    }
    setError("");
    await load();
    return true;
  }

  function reset() {
    setForm(EMPTY);
    setEditingId(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const body = {
      name: form.name,
      sellPricePkr: form.sellPricePkr,
      keywords: form.keywords,
      ...(form.costPkr !== "" && { costPkr: form.costPkr }),
    };
    const ok = editingId
      ? await request("PATCH", { id: editingId, ...body })
      : await request("POST", body);
    if (ok) reset();
    setSaving(false);
  }

  const field = (key: keyof typeof EMPTY) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  return (
    <Nav>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">My products</h1>
          <p className="text-sm text-muted-foreground">
            When a buyer asks for one of these, the reply draft quotes your price.
          </p>
        </div>

        <form onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Label className="flex-col items-start">
              Product name
              <Input required placeholder="M10 wireless earbuds" {...field("name")} />
            </Label>
            <Label className="flex-col items-start">
              Words buyers use, separated by commas
              <Input placeholder="earbuds, airpods, ear buds" {...field("keywords")} />
            </Label>
            <Label className="flex-col items-start">
              Selling price (PKR)
              <Input required type="number" min={1} inputMode="numeric" {...field("sellPricePkr")} />
            </Label>
            <Label className="flex-col items-start">
              Your cost (PKR, optional)
              <Input type="number" min={0} inputMode="numeric" {...field("costPkr")} />
            </Label>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>
              {editingId ? "Save changes" : "Add product"}
            </Button>
            {editingId && (
              <Button type="button" variant="ghost" onClick={reset}>
                Cancel
              </Button>
            )}
          </div>
        </form>

        {products === null ? (
          !error && <p className="text-sm text-muted-foreground">Loading...</p>
        ) : products.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No products yet. Add the first one above.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {products.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-words">{p.name}</p>
                  <p className="text-xs break-words text-muted-foreground">{p.keywords.join(", ")}</p>
                </div>
                <span className="font-medium tabular-nums">PKR {p.sellPricePkr.toLocaleString()}</span>
                <Label className="text-xs">
                  <Switch
                    checked={p.inStock}
                    onCheckedChange={(v) => void request("PATCH", { id: p.id, inStock: v })}
                  />
                  In stock
                </Label>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Edit ${p.name}`}
                  onClick={() => {
                    setEditingId(p.id);
                    setForm({
                      name: p.name,
                      sellPricePkr: String(p.sellPricePkr),
                      costPkr: String(p.costPkr),
                      keywords: p.keywords.join(", "),
                    });
                    window.scrollTo(0, 0);
                  }}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Delete ${p.name}`}
                  onClick={() => {
                    if (confirm(`Delete ${p.name}?`)) {
                      if (editingId === p.id) reset();
                      void request("DELETE", undefined, `?id=${p.id}`);
                    }
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Nav>
  );
}
