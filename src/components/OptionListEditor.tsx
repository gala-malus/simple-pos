import { Button } from "@goodwork/ui/components/button";
import { Field } from "@goodwork/ui/components/field";
import { Input } from "@goodwork/ui/components/input";
import { Item } from "@goodwork/ui/components/item";
import { Notice } from "@goodwork/ui/components/notice";
import { Row } from "@goodwork/ui/components/row";
import { Stack } from "@goodwork/ui/components/stack";
import { Text } from "@goodwork/ui/components/text";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";

import {
  formatMoney,
  getCurrencyInfo,
  normalizeOptionColor,
  parseOptionPriceAddInput,
} from "../pos-logic";
import type { ProductOption } from "../pos-logic";

const OPTION_COLOR_PRESETS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: "#4a7c59", label: "Matcha" },
  { hex: "#c2121f", label: "Crimson" },
  { hex: "#0284c7", label: "Ocean" },
  { hex: "#d97706", label: "Amber" },
  { hex: "#7c4a2d", label: "Cocoa" },
  { hex: "#9333ea", label: "Plum" },
  { hex: "#ec4899", label: "Rose" },
  { hex: "#1f2937", label: "Charcoal" },
];

export function OptionColorDot({
  color,
  size = "sm",
}: {
  color?: string;
  size?: "xs" | "sm" | "md";
}) {
  const safe = normalizeOptionColor(color ?? "");
  if (safe === "") {
    return null;
  }
  const sizeClass =
    size === "xs" ? "size-2.5" : size === "md" ? "size-4" : "size-3";
  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} border-border inline-block shrink-0 rounded-full border`}
      style={{ backgroundColor: safe }}
    />
  );
}

interface ColorPickerRowProps {
  value: string;
  disabled: boolean;
  labelPrefix: string;
  onChange: (nextColor: string) => void;
}

function ColorPickerRow({
  value,
  disabled,
  labelPrefix,
  onChange,
}: ColorPickerRowProps) {
  const normalized = normalizeOptionColor(value);
  return (
    <Row gap={2} align="center" wrap>
      <Button
        type="button"
        variant={normalized === "" ? "secondary" : "ghost"}
        size="xs"
        disabled={disabled}
        aria-pressed={normalized === ""}
        onClick={() => onChange("")}
      >
        No color
      </Button>
      {OPTION_COLOR_PRESETS.map((preset) => {
        const isSelected = normalized === preset.hex;
        return (
          <Button
            key={preset.hex}
            type="button"
            variant="outline"
            size="icon-xs"
            disabled={disabled}
            aria-label={`${labelPrefix} ${preset.label} color`}
            aria-pressed={isSelected}
            className={
              isSelected
                ? "border-app-accent ring-app-accent ring-2"
                : "border-border-muted"
            }
            onClick={() => onChange(isSelected ? "" : preset.hex)}
            icon={<OptionColorDot color={preset.hex} size="sm" />}
          />
        );
      })}
      <Input
        type="color"
        aria-label={`${labelPrefix} custom color`}
        disabled={disabled}
        value={normalized || "#4a7c59"}
        onChange={(event) =>
          onChange(normalizeOptionColor(event.target.value))
        }
        className="h-7 w-9 cursor-pointer p-0.5"
      />
    </Row>
  );
}

interface OptionListEditorProps {
  enabled: boolean;
  options: readonly ProductOption[];
  currency: string;
  disabled: boolean;
  error?: string | null;
  onEnabledChange: (next: boolean) => void;
  onOptionsChange: (next: ProductOption[]) => void;
}

export function OptionListEditor({
  enabled,
  options,
  currency,
  disabled,
  error = null,
  onEnabledChange,
  onOptionsChange,
}: OptionListEditorProps) {
  const [draftDescription, setDraftDescription] = useState("");
  const [draftPriceAdd, setDraftPriceAdd] = useState("");
  const [draftColor, setDraftColor] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const [draftPriceError, setDraftPriceError] = useState<string | null>(null);

  const [editingOptId, setEditingOptId] = useState<string | null>(null);
  const [editOptDesc, setEditOptDesc] = useState("");
  const [editOptPriceAdd, setEditOptPriceAdd] = useState("");
  const [editOptColor, setEditOptColor] = useState("");
  const [editOptError, setEditOptError] = useState<string | null>(null);
  const [editOptPriceError, setEditOptPriceError] = useState<string | null>(
    null
  );

  const currencySymbol = getCurrencyInfo(currency).symbol;
  const priceAddLabel = `Add to price (+${currencySymbol})`;

  function handleAddOption() {
    if (disabled) {
      return;
    }
    const cleanDesc = draftDescription.trim().replace(/\s+/g, " ");
    if (cleanDesc === "") {
      setDraftError("Enter an option description.");
      return;
    }
    const duplicate = options.some(
      (opt) => opt.description.toLowerCase() === cleanDesc.toLowerCase()
    );
    if (duplicate) {
      setDraftError("That option already exists on this item.");
      return;
    }
    const parsedPriceAdd = parseOptionPriceAddInput(draftPriceAdd);
    if (parsedPriceAdd === null) {
      setDraftPriceError("Enter 0 or a positive amount.");
      return;
    }
    const nextOption: ProductOption = {
      color: normalizeOptionColor(draftColor),
      description: cleanDesc,
      id: crypto.randomUUID(),
      priceAdd: parsedPriceAdd,
    };
    onOptionsChange([...options, nextOption]);
    setDraftDescription("");
    setDraftPriceAdd("");
    setDraftColor("");
    setDraftError(null);
    setDraftPriceError(null);
  }

  function handleRemoveOption(optionId: string) {
    onOptionsChange(options.filter((opt) => opt.id !== optionId));
    if (editingOptId === optionId) {
      setEditingOptId(null);
      setEditOptError(null);
      setEditOptPriceError(null);
    }
  }

  function handleMoveOption(index: number, direction: "up" | "down") {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= options.length) {
      return;
    }
    const next = [...options];
    const [moved] = next.splice(index, 1);
    if (moved) {
      next.splice(target, 0, moved);
      onOptionsChange(next);
    }
  }

  function startEditOption(option: ProductOption) {
    setEditingOptId(option.id);
    setEditOptDesc(option.description);
    setEditOptPriceAdd(
      option.priceAdd > 0 ? option.priceAdd.toFixed(2) : ""
    );
    setEditOptColor(option.color);
    setEditOptError(null);
    setEditOptPriceError(null);
  }

  function saveEditOption(optionId: string) {
    const cleanDesc = editOptDesc.trim().replace(/\s+/g, " ");
    if (cleanDesc === "") {
      setEditOptError("Enter an option description.");
      return;
    }
    const duplicate = options.some(
      (opt) =>
        opt.id !== optionId &&
        opt.description.toLowerCase() === cleanDesc.toLowerCase()
    );
    if (duplicate) {
      setEditOptError("Another option already has that description.");
      return;
    }
    const parsedPriceAdd = parseOptionPriceAddInput(editOptPriceAdd);
    if (parsedPriceAdd === null) {
      setEditOptPriceError("Enter 0 or a positive amount.");
      return;
    }
    onOptionsChange(
      options.map((opt) =>
        opt.id === optionId
          ? {
              ...opt,
              color: normalizeOptionColor(editOptColor),
              description: cleanDesc,
              priceAdd: parsedPriceAdd,
            }
          : opt
      )
    );
    setEditingOptId(null);
    setEditOptError(null);
    setEditOptPriceError(null);
  }

  return (
    <Stack
      gap={3}
      pad={3}
      className="border-border-muted bg-card/60 rounded-lg border"
    >
      <Row justify="between" align="center" gap={3}>
        <Stack gap={0}>
          <Text as="span" size="sm" weight="medium">
            Single-selection options
          </Text>
          <Text as="span" size="xs" tone="muted">
            Show a popup to choose one option before adding to cart.
          </Text>
        </Stack>
        <Input
          kind="toggle"
          checked={enabled}
          disabled={disabled}
          aria-label="Enable single-selection options"
          onCheckedChange={(checked) => onEnabledChange(checked === true)}
        />
      </Row>

      {enabled ? (
        <Stack gap={3} className="border-border-muted border-t pt-3">
          {options.length > 0 ? (
            <Stack
              as="ul"
              gap={1}
              aria-label="Configured item options"
              className="divide-border-muted border-border-muted bg-background/60 divide-y rounded-lg border"
            >
              {options.map((option, index) => {
                const isEditing = editingOptId === option.id;
                if (isEditing) {
                  return (
                    <Item
                      as="li"
                      key={option.id}
                      variant="row"
                      className="block p-2.5"
                    >
                      <Stack gap={2}>
                        <Row gap={2} align="start">
                          <Stack grow className="min-w-36">
                            <Field
                              label="Option description"
                              error={editOptError}
                              control={(field) => (
                                <Input
                                  {...field}
                                  kind="text"
                                  value={editOptDesc}
                                  disabled={disabled}
                                  onKeyDown={(event) => {
                                    if (event.key === "Enter") {
                                      event.preventDefault();
                                      saveEditOption(option.id);
                                    }
                                  }}
                                  onChange={(event) => {
                                    setEditOptDesc(event.target.value);
                                    if (editOptError !== null) {
                                      setEditOptError(null);
                                    }
                                  }}
                                />
                              )}
                            />
                          </Stack>
                          <Stack className="w-44 shrink-0">
                            <Field
                              label={priceAddLabel}
                              error={editOptPriceError}
                              control={(field) => (
                                <Input
                                  {...field}
                                  kind="number"
                                  inputMode="decimal"
                                  min="0"
                                  step="0.01"
                                  placeholder="Optional"
                                  value={editOptPriceAdd}
                                  disabled={disabled}
                                  onKeyDown={(event) => {
                                    if (event.key === "Enter") {
                                      event.preventDefault();
                                      saveEditOption(option.id);
                                    }
                                  }}
                                  onChange={(event) => {
                                    setEditOptPriceAdd(event.target.value);
                                    if (editOptPriceError !== null) {
                                      setEditOptPriceError(null);
                                    }
                                  }}
                                />
                              )}
                            />
                          </Stack>
                        </Row>
                        <Stack gap={1}>
                          <Text as="span" size="xs" tone="muted">
                            Color (optional)
                          </Text>
                          <ColorPickerRow
                            value={editOptColor}
                            disabled={disabled}
                            labelPrefix={`Edit ${option.description}`}
                            onChange={setEditOptColor}
                          />
                        </Stack>
                        <Row justify="end" gap={2}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={disabled}
                            onClick={() => {
                              setEditingOptId(null);
                              setEditOptError(null);
                              setEditOptPriceError(null);
                            }}
                            icon={<X className="size-3.5" />}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            variant="accent"
                            size="xs"
                            disabled={disabled}
                            onClick={() => saveEditOption(option.id)}
                            icon={<Check className="size-3.5" />}
                          >
                            Done
                          </Button>
                        </Row>
                      </Stack>
                    </Item>
                  );
                }

                return (
                  <Item
                    as="li"
                    key={option.id}
                    variant="row"
                    size="xs"
                    className="px-2.5 py-2"
                    title={
                      <Row gap={2} align="center">
                        <OptionColorDot color={option.color} size="sm" />
                        <Text as="span" size="sm" weight="medium" truncate>
                          {option.description}
                        </Text>
                        {option.priceAdd > 0 ? (
                          <Text
                            as="span"
                            size="xs"
                            font="mono"
                            weight="medium"
                            tone="muted"
                          >
                            +{formatMoney(option.priceAdd, currency)}
                          </Text>
                        ) : null}
                        {option.color !== "" ? (
                          <Text as="span" size="xs" font="mono" tone="subtle">
                            {option.color}
                          </Text>
                        ) : null}
                      </Row>
                    }
                    actions={
                      <Row gap={1} align="center" wrap={false}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={disabled || index === 0}
                          aria-label={`Move option ${option.description} up`}
                          onClick={() => handleMoveOption(index, "up")}
                          icon={<ArrowUp className="size-3.5" />}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={disabled || index === options.length - 1}
                          aria-label={`Move option ${option.description} down`}
                          onClick={() => handleMoveOption(index, "down")}
                          icon={<ArrowDown className="size-3.5" />}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={disabled}
                          aria-label={`Edit option ${option.description}`}
                          onClick={() => startEditOption(option)}
                          icon={<Pencil className="size-3.5" />}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={disabled}
                          aria-label={`Remove option ${option.description}`}
                          onClick={() => handleRemoveOption(option.id)}
                          icon={<Trash2 className="size-3.5" />}
                        />
                      </Row>
                    }
                  />
                );
              })}
            </Stack>
          ) : (
            <Text size="xs" tone="muted">
              No options yet. Add choices below (each has a description, an
              optional price add-on, and an optional color).
            </Text>
          )}

          <Stack
            gap={2}
            pad={3}
            className="border-border-muted bg-background/40 rounded-lg border"
          >
            <Row gap={2} align="end">
              <Stack grow className="min-w-36">
                <Field
                  label="Option description"
                  error={draftError}
                  control={(field) => (
                    <Input
                      {...field}
                      kind="text"
                      placeholder="e.g. Oat milk, Hot, Large"
                      value={draftDescription}
                      disabled={disabled}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          handleAddOption();
                        }
                      }}
                      onChange={(event) => {
                        setDraftDescription(event.target.value);
                        if (draftError !== null) {
                          setDraftError(null);
                        }
                      }}
                    />
                  )}
                />
              </Stack>
              <Stack className="w-44 shrink-0">
                <Field
                  label={priceAddLabel}
                  error={draftPriceError}
                  control={(field) => (
                    <Input
                      {...field}
                      kind="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      placeholder="Optional"
                      value={draftPriceAdd}
                      disabled={disabled}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          handleAddOption();
                        }
                      }}
                      onChange={(event) => {
                        setDraftPriceAdd(event.target.value);
                        if (draftPriceError !== null) {
                          setDraftPriceError(null);
                        }
                      }}
                    />
                  )}
                />
              </Stack>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={handleAddOption}
                icon={<Plus className="size-4" />}
              >
                Add option
              </Button>
            </Row>

            <Stack gap={1}>
              <Row gap={2} align="center">
                <Text as="span" size="xs" tone="muted">
                  Color (optional)
                </Text>
                {draftColor !== "" ? (
                  <Row gap={1} align="center">
                    <OptionColorDot color={draftColor} size="xs" />
                    <Text as="span" size="xs" font="mono" tone="subtle">
                      {draftColor}
                    </Text>
                  </Row>
                ) : null}
              </Row>
              <ColorPickerRow
                value={draftColor}
                disabled={disabled}
                labelPrefix="Option"
                onChange={setDraftColor}
              />
            </Stack>
          </Stack>

          {error ? (
            <Notice tone="error" layout="inline">
              {error}
            </Notice>
          ) : null}
        </Stack>
      ) : null}
    </Stack>
  );
}
