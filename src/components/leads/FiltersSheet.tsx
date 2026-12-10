"use client";

import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import {
  CITIES,
  countActiveFilters,
  type LeadFilters,
  STAGES,
  type ViewId,
} from "@/lib/inbox";
import { SOURCE_OPTIONS } from "@/lib/sources";

const SOURCE_GROUPS = [
  ["all", "All sources"],
  ["youtube", "YouTube"],
  ["facebook", "Facebook"],
  ["social", "Social Finder"],
] as const;

const DATE_PRESETS = {
  all: "All time",
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  custom: "Custom range",
};

function datePresetPatch(preset: string): Partial<LeadFilters> {
  if (preset === "all") return { datePreset: preset, dateFrom: "", dateTo: "" };
  if (preset === "custom") return { datePreset: preset };
  const now = new Date();
  const from = new Date(now);
  if (preset === "7d") from.setDate(now.getDate() - 7);
  if (preset === "30d") from.setDate(now.getDate() - 30);
  return {
    datePreset: preset,
    dateFrom: from.toISOString().slice(0, 10),
    dateTo: now.toISOString().slice(0, 10),
  };
}

function Picker({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: Record<string, string>;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Select
        items={options}
        value={value}
        disabled={disabled}
        onValueChange={(v) => onChange(v ?? "all")}
      >
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(options).map(([id, text]) => (
            <SelectItem key={id} value={id}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function FiltersSheet({
  view,
  filters,
  onChange,
  onReset,
  watchlists,
  categories,
}: {
  view: ViewId;
  filters: LeadFilters;
  onChange: (patch: Partial<LeadFilters>) => void;
  onReset: () => void;
  watchlists: Array<{ id: number; name: string }>;
  categories: string[];
}) {
  const active = countActiveFilters(view, filters);
  const textField = (
    key: "dateFrom" | "dateTo" | "minBudget" | "maxBudget",
    label: string,
    type: "date" | "number",
    placeholder?: string
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`filter-${key}`}>{label}</Label>
      <Input
        id={`filter-${key}`}
        type={type}
        placeholder={placeholder}
        value={filters[key]}
        onChange={(e) =>
          onChange({
            [key]: e.target.value,
            ...(type === "date" ? { datePreset: "custom" } : {}),
          })
        }
      />
    </div>
  );

  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" size="sm" />}>
        <SlidersHorizontal className="size-3.5" />
        Filters
        {active > 0 && (
          <Badge variant="secondary" className="tabular-nums">
            {active}
          </Badge>
        )}
      </SheetTrigger>
      <SheetContent className="gap-0 overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription>Changes apply to the list right away.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          <div className="flex flex-wrap gap-1.5">
            {SOURCE_GROUPS.map(([id, label]) => (
              <Button
                key={id}
                size="xs"
                aria-pressed={filters.sourceGroup === id}
                variant={filters.sourceGroup === id ? "default" : "outline"}
                onClick={() => onChange({ sourceGroup: id, source: "all" })}
              >
                {label}
              </Button>
            ))}
          </div>

          <Picker
            label={view === "all" ? "Stage" : "Stage (set by view)"}
            disabled={view !== "all"}
            value={filters.status}
            options={{ all: "All stages", ...Object.fromEntries(STAGES.map((s) => [s.id, s.label])) }}
            onChange={(status) => onChange({ status })}
          />
          <Picker
            label="City"
            value={filters.city}
            options={Object.fromEntries(CITIES.map((c) => [c, c === "all" ? "All cities" : c]))}
            onChange={(city) => onChange({ city })}
          />
          <Picker
            label="Category"
            value={filters.category}
            options={Object.fromEntries(categories.map((c) => [c, c === "all" ? "All categories" : c]))}
            onChange={(category) => onChange({ category })}
          />
          <Picker
            label="Exact source"
            value={filters.source}
            options={{
              all: "All sources",
              ...Object.fromEntries(SOURCE_OPTIONS.map((s) => [s.id, s.shortLabel])),
            }}
            onChange={(source) => onChange({ source, sourceGroup: "all" })}
          />
          <Picker
            label="Watchlist"
            value={filters.watchlist}
            options={{
              all: "All watchlists",
              ...Object.fromEntries(watchlists.map((w) => [String(w.id), w.name])),
            }}
            onChange={(watchlist) => onChange({ watchlist })}
          />
          <Picker
            label="Assignee"
            value={filters.assignee}
            options={{ all: "All operators", Ali: "Ali", Sara: "Sara", Usman: "Usman" }}
            onChange={(assignee) => onChange({ assignee })}
          />

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label>Min score</Label>
              <span className="font-mono text-xs text-muted-foreground">{filters.minScore}</span>
            </div>
            <Slider
              value={[filters.minScore]}
              min={0}
              max={100}
              step={5}
              onValueChange={(val) => {
                const next = Array.isArray(val) ? val[0] : val;
                if (typeof next === "number") onChange({ minScore: next });
              }}
            />
          </div>

          <Picker
            label="Date range"
            value={filters.datePreset}
            options={DATE_PRESETS}
            onChange={(preset) => onChange(datePresetPatch(preset))}
          />
          <div className="grid grid-cols-2 gap-3">
            {textField("dateFrom", "From date", "date")}
            {textField("dateTo", "To date", "date")}
            {textField("minBudget", "Min budget (PKR)", "number", "e.g. 5000")}
            {textField("maxBudget", "Max budget (PKR)", "number", "e.g. 100000")}
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="filter-has-budget"
              checked={filters.hasBudgetOnly}
              onCheckedChange={(c) => onChange({ hasBudgetOnly: Boolean(c) })}
            />
            <Label htmlFor="filter-has-budget" className="cursor-pointer text-xs font-normal">
              Has PKR budget only
            </Label>
          </div>

          <Button variant="outline" size="sm" className="w-full" onClick={onReset}>
            <RotateCcw className="size-3.5" />
            Reset filters
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
