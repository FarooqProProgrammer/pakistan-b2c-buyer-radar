"use client";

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
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";

export interface Choice {
  value: string;
  label: string;
}

export function FilterSelect({
  label,
  value,
  choices,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  choices: Choice[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Select
        items={Object.fromEntries(choices.map((c) => [c.value, c.label]))}
        value={value}
        onValueChange={(v) => v && onChange(v)}
        disabled={disabled}
      >
        <SelectTrigger className="w-full" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {choices.map((c) => (
            <SelectItem key={c.value} value={c.value}>
              {c.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function FilterSheet({
  open,
  onOpenChange,
  selects,
  minScore,
  onMinScore,
  dateFrom,
  dateTo,
  onDate,
  minBudget,
  maxBudget,
  onBudget,
  hasBudgetOnly,
  onHasBudgetOnly,
  onReset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selects: Array<Parameters<typeof FilterSelect>[0]>;
  minScore: number;
  onMinScore: (value: number) => void;
  dateFrom: string;
  dateTo: string;
  onDate: (from: string, to: string) => void;
  minBudget: string;
  maxBudget: string;
  onBudget: (min: string, max: string) => void;
  hasBudgetOnly: boolean;
  onHasBudgetOnly: (value: boolean) => void;
  onReset: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-4 overflow-y-auto p-5">
        <SheetTitle className="font-display text-xl">Filters</SheetTitle>
        <SheetDescription>Changes apply straight away.</SheetDescription>
        {selects.map((s) => (
          <FilterSelect key={s.label} {...s} />
        ))}
        <div className="space-y-2">
          <Label>Minimum score: {minScore}</Label>
          <Slider
            aria-label="Minimum score"
            min={0}
            max={100}
            step={5}
            value={[minScore]}
            onValueChange={(v) => onMinScore(Array.isArray(v) ? v[0] : v)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Label className="flex-col items-start">
            From
            <Input type="date" value={dateFrom} onChange={(e) => onDate(e.target.value, dateTo)} />
          </Label>
          <Label className="flex-col items-start">
            To
            <Input type="date" value={dateTo} onChange={(e) => onDate(dateFrom, e.target.value)} />
          </Label>
          <Label className="flex-col items-start">
            Min budget (PKR)
            <Input type="number" value={minBudget} onChange={(e) => onBudget(e.target.value, maxBudget)} />
          </Label>
          <Label className="flex-col items-start">
            Max budget (PKR)
            <Input type="number" value={maxBudget} onChange={(e) => onBudget(minBudget, e.target.value)} />
          </Label>
        </div>
        <Label>
          <Checkbox checked={hasBudgetOnly} onCheckedChange={(v) => onHasBudgetOnly(Boolean(v))} />
          Only leads that mention a budget
        </Label>
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => onOpenChange(false)}>
            Show leads
          </Button>
          <Button variant="outline" onClick={onReset}>
            Reset
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
