import { Button } from "@goodwork/ui/components/button";
import { Choice } from "@goodwork/ui/components/choice";
import { Field } from "@goodwork/ui/components/field";
import { Form, FormActions } from "@goodwork/ui/components/form";
import { Grid } from "@goodwork/ui/components/grid";
import { Input } from "@goodwork/ui/components/input";
import { Item } from "@goodwork/ui/components/item";
import { Notice } from "@goodwork/ui/components/notice";
import { Overlay } from "@goodwork/ui/components/overlay";
import { Progress } from "@goodwork/ui/components/progress";
import { Row } from "@goodwork/ui/components/row";
import { Stack } from "@goodwork/ui/components/stack";
import { Text } from "@goodwork/ui/components/text";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState } from "react";

import { saveTextFile, SaveCancelledError } from "../file-save";
import { toast } from "../toast";
import {
  buildMenuCsv,
  buildMenuExportFilename,
  categoryExists,
  formatMoney,
  getCurrencyInfo,
  hasActiveOptions,
  normalizeCategoryName,
  parseMenuCsv,
  parsePriceInput,
} from "../pos-logic";
import type {
  Category,
  ImportedMenuItem,
  Product,
  ProductOption,
} from "../pos-logic";
import { OptionColorDot, OptionListEditor } from "./OptionListEditor";

const NO_CATEGORY_VALUE = "__none__";

export type MenuImportMode = "append" | "replace";

interface EditItemsPanelProps {
  products: readonly Product[];
  categories: readonly Category[];
  currency: string;
  canWrite: boolean;
  onAddCategory: (name: string) => Promise<void>;
  onRemoveCategory: (category: Category) => Promise<void>;
  onAddProduct: (
    name: string,
    price: number,
    category: string,
    optionsEnabled: boolean,
    options: readonly ProductOption[]
  ) => Promise<void>;
  onUpdateProduct: (
    id: string,
    name: string,
    price: number,
    category: string,
    optionsEnabled: boolean,
    options: readonly ProductOption[]
  ) => Promise<void>;
  onRemoveProduct: (id: string) => Promise<void>;
  onMoveProduct: (index: number, direction: "up" | "down") => Promise<void>;
  onImportMenu: (
    items: readonly ImportedMenuItem[],
    mode: MenuImportMode
  ) => Promise<{ itemsImported: number; categoriesAdded: number }>;
}

export function EditItemsPanel({
  products,
  categories,
  currency,
  canWrite,
  onAddCategory,
  onRemoveCategory,
  onAddProduct,
  onUpdateProduct,
  onRemoveProduct,
  onMoveProduct,
  onImportMenu,
}: EditItemsPanelProps) {
  const [categoryDraft, setCategoryDraft] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [addingCategory, setAddingCategory] = useState(false);
  const [removingCategoryId, setRemovingCategoryId] = useState<string | null>(
    null
  );

  const [nameDraft, setNameDraft] = useState("");
  const [priceDraft, setPriceDraft] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<string>(NO_CATEGORY_VALUE);
  const [optionsEnabledDraft, setOptionsEnabledDraft] = useState(false);
  const [optionsDraft, setOptionsDraft] = useState<ProductOption[]>([]);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [menuNotice, setMenuNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editCategory, setEditCategory] = useState<string>(NO_CATEGORY_VALUE);
  const [editOptionsEnabled, setEditOptionsEnabled] = useState(false);
  const [editOptions, setEditOptions] = useState<ProductOption[]>([]);
  const [editError, setEditError] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState("");
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<MenuImportMode>("append");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const currencySymbol = getCurrencyInfo(currency).symbol;
  const priceLabel = `Price (${currencySymbol})`;
  const categoryInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const priceInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categorySelectOptions = [
    { label: "No category", value: NO_CATEGORY_VALUE },
    ...categories.map((category) => ({
      label: category.name,
      value: category.name,
    })),
  ];

  const effectiveSelectedCategory = categorySelectOptions.some(
    (option) => option.value === selectedCategory
  )
    ? selectedCategory
    : NO_CATEGORY_VALUE;

  const parsedImport =
    importCsvText.trim() === ""
      ? { errors: [], items: [] }
      : parseMenuCsv(importCsvText);

  const importOptionPriceCount = parsedImport.items.reduce(
    (sum, item) =>
      sum + item.options.filter((opt) => opt.priceAdd > 0).length,
    0
  );

  const importNewCategoryCount = (() => {
    const names = new Set<string>();
    for (const item of parsedImport.items) {
      if (item.category === "") {
        continue;
      }
      const existsAlready =
        importMode === "append" && categoryExists(categories, item.category);
      if (!existsAlready) {
        names.add(item.category.toLowerCase());
      }
    }
    return names.size;
  })();

  function validateCategory(value: string): string | null {
    const clean = normalizeCategoryName(value);
    if (clean === "") {
      return "Enter a category name.";
    }
    if (categoryExists(categories, clean)) {
      return "That category already exists.";
    }
    return null;
  }

  function validateName(value: string): string | null {
    return value.trim() === "" ? "Enter an item name." : null;
  }

  function validatePrice(value: string): string | null {
    return parsePriceInput(value) === null
      ? "Enter a valid price (0 or more)."
      : null;
  }

  async function handleExportMenuCsv() {
    if (products.length === 0) {
      return;
    }
    const filename = buildMenuExportFilename();
    const csv = `﻿${buildMenuCsv(products)}`;
    try {
      await saveTextFile(filename, csv, "text/csv;charset=utf-8");
      const message = `Exported ${String(products.length)} ${products.length === 1 ? "item" : "items"} to ${filename}.`;
      setMenuNotice({ message, tone: "success" });
      toast(message, "success");
    } catch (error) {
      if (error instanceof SaveCancelledError) return;
      const message =
        error instanceof Error ? error.message : "Could not export the menu CSV.";
      setMenuNotice({ message, tone: "error" });
      toast(message, "error");
    }
  }

  function openImportDialog() {
    setImportCsvText("");
    setImportFileName(null);
    setImportMode("append");
    setImportError(null);
    setMenuNotice(null);
    setImportOpen(true);
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) {
      return;
    }
    try {
      const content = await file.text();
      setImportCsvText(content);
      setImportFileName(file.name);
      setImportError(null);
    } catch {
      setImportError("Could not read that file. Make sure it is a CSV file.");
    }
  }

  async function handleConfirmImport() {
    if (!canWrite || importing) {
      return;
    }
    if (parsedImport.items.length === 0) {
      setImportError("Add at least one valid item row to import.");
      return;
    }
    setImporting(true);
    setImportError(null);
    try {
      const result = await onImportMenu(parsedImport.items, importMode);
      setImportOpen(false);
      const catSummary =
        result.categoriesAdded > 0
          ? ` and ${String(result.categoriesAdded)} ${result.categoriesAdded === 1 ? "category" : "categories"}`
          : "";
      setMenuNotice({
        message: `${importMode === "replace" ? "Replaced menu with" : "Imported"} ${String(result.itemsImported)} ${result.itemsImported === 1 ? "item" : "items"}${catSummary}.`,
        tone: "success",
      });
    } catch (error) {
      setImportError(
        error instanceof Error
          ? error.message
          : "Could not import the menu. Try again."
      );
    } finally {
      setImporting(false);
    }
  }

  async function handleAddCategorySubmit() {
    if (!canWrite || addingCategory) {
      return;
    }
    const nextError = validateCategory(categoryDraft);
    setCategoryError(nextError);
    if (nextError !== null) {
      categoryInputRef.current?.focus();
      return;
    }
    const clean = normalizeCategoryName(categoryDraft);
    setAddingCategory(true);
    setActionError(null);
    try {
      await onAddCategory(clean);
      setCategoryDraft("");
      setCategoryError(null);
      setSelectedCategory(clean);
      categoryInputRef.current?.focus();
    } catch (error) {
      setCategoryError(
        error instanceof Error
          ? error.message
          : "Could not add category. Try again."
      );
    } finally {
      setAddingCategory(false);
    }
  }

  async function handleRemoveCategory(category: Category) {
    if (!canWrite || removingCategoryId !== null) {
      return;
    }
    setRemovingCategoryId(category.id);
    setActionError(null);
    try {
      await onRemoveCategory(category);
      if (selectedCategory === category.name) {
        setSelectedCategory(NO_CATEGORY_VALUE);
      }
      if (editCategory === category.name) {
        setEditCategory(NO_CATEGORY_VALUE);
      }
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Could not remove category. Try again."
      );
    } finally {
      setRemovingCategoryId(null);
    }
  }

  async function handleAddSubmit() {
    if (!canWrite || adding) {
      return;
    }
    const nextNameError = validateName(nameDraft);
    const nextPriceError = validatePrice(priceDraft);
    const nextOptionsError =
      optionsEnabledDraft && optionsDraft.length === 0
        ? "Add at least one option, or turn single-selection options off."
        : null;
    setNameError(nextNameError);
    setPriceError(nextPriceError);
    setOptionsError(nextOptionsError);
    if (nextNameError !== null) {
      nameInputRef.current?.focus();
      return;
    }
    if (nextPriceError !== null) {
      priceInputRef.current?.focus();
      return;
    }
    if (nextOptionsError !== null) {
      return;
    }
    const parsedPrice = parsePriceInput(priceDraft);
    if (parsedPrice === null) {
      return;
    }
    const categoryValue =
      effectiveSelectedCategory === NO_CATEGORY_VALUE
        ? ""
        : effectiveSelectedCategory;

    setAdding(true);
    setActionError(null);
    try {
      await onAddProduct(
        nameDraft.trim(),
        parsedPrice,
        categoryValue,
        optionsEnabledDraft,
        optionsDraft
      );
      setNameDraft("");
      setPriceDraft("");
      setOptionsEnabledDraft(false);
      setOptionsDraft([]);
      setNameError(null);
      setPriceError(null);
      setOptionsError(null);
      nameInputRef.current?.focus();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Could not add the item. Try again."
      );
    } finally {
      setAdding(false);
    }
  }

  function startEditing(product: Product) {
    setEditingId(product.id);
    setEditName(product.name);
    setEditPrice(product.price.toFixed(2));
    setEditCategory(
      product.category !== "" ? product.category : NO_CATEGORY_VALUE
    );
    setEditOptionsEnabled(product.optionsEnabled);
    setEditOptions(product.options.map((opt) => ({ ...opt })));
    setEditError(null);
    setActionError(null);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditError(null);
  }

  async function handleSaveEdit(productId: string) {
    if (!canWrite || busyId !== null) {
      return;
    }
    const trimmedName = editName.trim();
    const parsedPrice = parsePriceInput(editPrice);
    if (trimmedName === "") {
      setEditError("Enter an item name.");
      return;
    }
    if (parsedPrice === null) {
      setEditError("Enter a valid price (0 or more).");
      return;
    }
    if (editOptionsEnabled && editOptions.length === 0) {
      setEditError(
        "Add at least one option, or turn single-selection options off."
      );
      return;
    }
    const categoryValue =
      editCategory === NO_CATEGORY_VALUE ? "" : editCategory;
    setBusyId(productId);
    setEditError(null);
    try {
      await onUpdateProduct(
        productId,
        trimmedName,
        parsedPrice,
        categoryValue,
        editOptionsEnabled,
        editOptions
      );
      setEditingId(null);
    } catch (error) {
      setEditError(
        error instanceof Error
          ? error.message
          : "Could not save changes. Try again."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleMove(
    productId: string,
    index: number,
    direction: "up" | "down"
  ) {
    if (!canWrite || busyId !== null) {
      return;
    }
    setBusyId(productId);
    setActionError(null);
    try {
      await onMoveProduct(index, direction);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Could not reorder item. Try again."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(productId: string) {
    if (!canWrite || busyId !== null) {
      return;
    }
    setBusyId(productId);
    setActionError(null);
    try {
      await onRemoveProduct(productId);
      if (editingId === productId) {
        setEditingId(null);
      }
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Could not remove item. Try again."
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Stack pad={4} gap={4} grow>
      <Row justify="between" align="center" gap={3}>
        <Stack gap={0}>
          <Text as="h2" size="base" weight="semibold">
            Menu &amp; categories
          </Text>
          <Text size="xs" tone="muted" font="mono">
            {products.length} {products.length === 1 ? "item" : "items"} ·{" "}
            {categories.length}{" "}
            {categories.length === 1 ? "category" : "categories"}
          </Text>
        </Stack>

        <Row gap={2} align="center">
          <Button
            variant="outline"
            size="sm"
            disabled={!canWrite || importing}
            onClick={openImportDialog}
            icon={<Upload className="size-4" />}
          >
            Import CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={products.length === 0}
            onClick={() => {
              void handleExportMenuCsv();
            }}
            icon={<Download className="size-4" />}
          >
            Export CSV
          </Button>
        </Row>
      </Row>

      {menuNotice ? (
        <Notice tone={menuNotice.tone} layout="inline">
          {menuNotice.message}
        </Notice>
      ) : null}

      <Stack
        as="section"
        gap={3}
        pad={4}
        aria-label="Categories"
        className="border-border-muted bg-muted/40 rounded-xl border"
      >
        <Row justify="between" align="center">
          <Text as="h2" size="base" weight="semibold">
            Categories
          </Text>
          <Text size="xs" tone="muted" font="mono">
            {categories.length}{" "}
            {categories.length === 1 ? "category" : "categories"}
          </Text>
        </Row>

        <Form
          layout="composer"
          onSubmit={() => {
            void handleAddCategorySubmit();
          }}
          fields={
            <Stack grow>
              <Field
                label="Category name"
                error={categoryError}
                control={(field) => (
                  <Input
                    {...field}
                    ref={categoryInputRef}
                    kind="text"
                    placeholder="e.g. Drinks, Pastries"
                    value={categoryDraft}
                    disabled={!canWrite || addingCategory}
                    onChange={(event) => {
                      const next = event.target.value;
                      setCategoryDraft(next);
                      if (categoryError !== null) {
                        setCategoryError(validateCategory(next));
                      }
                    }}
                  />
                )}
              />
            </Stack>
          }
          actions={
            <Button
              type="submit"
              variant="outline"
              disabled={!canWrite || addingCategory}
              icon={
                addingCategory ? (
                  <Progress kind="spinner" size="sm" label="Adding category" />
                ) : (
                  <Plus className="size-4" />
                )
              }
            >
              Add category
            </Button>
          }
        />

        {categories.length > 0 ? (
          <Row as="ul" gap={2} wrap aria-label="Item categories">
            {categories.map((category) => {
              const count = products.filter(
                (product) => product.category === category.name
              ).length;
              return (
                <Item
                  as="li"
                  key={category.id}
                  variant="outline"
                  size="xs"
                  className="bg-background rounded-full py-1 pr-1.5 pl-3"
                  title={
                    <Text as="span" size="xs" weight="medium">
                      {category.name}
                    </Text>
                  }
                  meta={
                    <Text as="span" size="xs" font="mono" tone="muted">
                      {count}
                    </Text>
                  }
                  actions={
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      disabled={!canWrite || removingCategoryId !== null}
                      aria-label={`Remove category ${category.name}`}
                      onClick={() => {
                        void handleRemoveCategory(category);
                      }}
                      icon={<X className="size-3" />}
                    />
                  }
                />
              );
            })}
          </Row>
        ) : (
          <Text size="xs" tone="muted">
            Optional — add categories to group and filter items on the Order
            panel.
          </Text>
        )}
      </Stack>

      <Stack
        as="section"
        gap={3}
        pad={4}
        aria-label="Add item"
        className="border-border-muted bg-muted/40 rounded-xl border"
      >
        <Text as="h2" size="base" weight="semibold">
          Add item to sell
        </Text>
        <Form
          layout="stack"
          onSubmit={() => {
            void handleAddSubmit();
          }}
          fields={
            <Stack gap={3}>
              <Grid cols={{ base: 1, sm: 3 }} gap={3}>
                <Field
                  label="Item name"
                  error={nameError}
                  control={(field) => (
                    <Input
                      {...field}
                      ref={nameInputRef}
                      kind="text"
                      placeholder="e.g. Espresso"
                      value={nameDraft}
                      disabled={!canWrite || adding}
                      onBlur={() => setNameError(validateName(nameDraft))}
                      onChange={(event) => {
                        const next = event.target.value;
                        setNameDraft(next);
                        if (nameError !== null) {
                          setNameError(validateName(next));
                        }
                      }}
                    />
                  )}
                />
                <Field
                  label={priceLabel}
                  error={priceError}
                  control={(field) => (
                    <Input
                      {...field}
                      ref={priceInputRef}
                      kind="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={priceDraft}
                      disabled={!canWrite || adding}
                      onBlur={() => setPriceError(validatePrice(priceDraft))}
                      onChange={(event) => {
                        const next = event.target.value;
                        setPriceDraft(next);
                        if (priceError !== null) {
                          setPriceError(validatePrice(next));
                        }
                      }}
                    />
                  )}
                />
                <Field
                  label="Category"
                  control={(field) => (
                    <Choice
                      {...field}
                      options={categorySelectOptions}
                      value={effectiveSelectedCategory}
                      disabled={!canWrite || adding}
                      onValueChange={(value) => {
                        setSelectedCategory(value ?? NO_CATEGORY_VALUE);
                      }}
                    />
                  )}
                />
              </Grid>

              <OptionListEditor
                enabled={optionsEnabledDraft}
                options={optionsDraft}
                currency={currency}
                disabled={!canWrite || adding}
                error={optionsError}
                onEnabledChange={(next) => {
                  setOptionsEnabledDraft(next);
                  if (!next) {
                    setOptionsError(null);
                  }
                }}
                onOptionsChange={(next) => {
                  setOptionsDraft(next);
                  if (next.length > 0 && optionsError !== null) {
                    setOptionsError(null);
                  }
                }}
              />
            </Stack>
          }
          actions={
            <FormActions justify="end">
              <Button
                type="submit"
                variant="accent"
                disabled={!canWrite || adding}
                icon={
                  adding ? (
                    <Progress kind="spinner" size="sm" label="Adding item" />
                  ) : (
                    <Plus className="size-4" />
                  )
                }
              >
                {adding ? "Adding…" : "Add item"}
              </Button>
            </FormActions>
          }
        />
      </Stack>

      {actionError ? (
        <Notice tone="error" layout="inline">
          {actionError}
        </Notice>
      ) : null}

      <Stack as="section" gap={3} aria-label="Item catalog">
        <Row justify="between" align="center">
          <Text as="h2" size="base" weight="semibold">
            Catalog order
          </Text>
          <Text size="xs" tone="muted" font="mono">
            {products.length} {products.length === 1 ? "item" : "items"}
          </Text>
        </Row>

        {products.length === 0 ? (
          <Notice
            layout="empty"
            title="No items yet"
            body="Add an item above or import a CSV menu. Reorder items here to change how they appear on the Order register."
          />
        ) : (
          <Stack
            as="ul"
            gap={2}
            aria-label="Editable items"
            className="divide-border-muted border-border-muted divide-y rounded-xl border"
          >
            {products.map((product, index) => {
              const isEditing = editingId === product.id;
              const isBusy = busyId === product.id;
              if (isEditing) {
                const editCategoryOptions = categorySelectOptions.some(
                  (option) => option.value === editCategory
                )
                  ? categorySelectOptions
                  : [
                      ...categorySelectOptions,
                      { label: editCategory, value: editCategory },
                    ];
                return (
                  <Item
                    as="li"
                    key={product.id}
                    variant="row"
                    className="block p-3"
                  >
                    <Form
                      layout="stack"
                      onSubmit={() => {
                        void handleSaveEdit(product.id);
                      }}
                      fields={
                        <Stack gap={3}>
                          <Grid cols={{ base: 1, sm: 3 }} gap={3}>
                            <Field
                              label="Item name"
                              control={(field) => (
                                <Input
                                  {...field}
                                  kind="text"
                                  value={editName}
                                  disabled={isBusy}
                                  onChange={(event) => {
                                    setEditName(event.target.value);
                                    if (editError !== null) {
                                      setEditError(null);
                                    }
                                  }}
                                />
                              )}
                            />
                            <Field
                              label={priceLabel}
                              control={(field) => (
                                <Input
                                  {...field}
                                  kind="number"
                                  inputMode="decimal"
                                  min="0"
                                  step="0.01"
                                  value={editPrice}
                                  disabled={isBusy}
                                  onChange={(event) => {
                                    setEditPrice(event.target.value);
                                    if (editError !== null) {
                                      setEditError(null);
                                    }
                                  }}
                                />
                              )}
                            />
                            <Field
                              label="Category"
                              control={(field) => (
                                <Choice
                                  {...field}
                                  options={editCategoryOptions}
                                  value={editCategory}
                                  disabled={isBusy}
                                  onValueChange={(value) => {
                                    setEditCategory(value ?? NO_CATEGORY_VALUE);
                                  }}
                                />
                              )}
                            />
                          </Grid>

                          <OptionListEditor
                            enabled={editOptionsEnabled}
                            options={editOptions}
                            currency={currency}
                            disabled={isBusy}
                            onEnabledChange={(next) => {
                              setEditOptionsEnabled(next);
                              if (editError !== null) {
                                setEditError(null);
                              }
                            }}
                            onOptionsChange={(next) => {
                              setEditOptions(next);
                              if (editError !== null) {
                                setEditError(null);
                              }
                            }}
                          />
                        </Stack>
                      }
                      error={
                        editError ? (
                          <Notice tone="error" layout="inline">
                            {editError}
                          </Notice>
                        ) : null
                      }
                      actions={
                        <FormActions justify="end" gap={2}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isBusy}
                            onClick={cancelEditing}
                            icon={<X className="size-3.5" />}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="submit"
                            variant="accent"
                            size="sm"
                            disabled={isBusy}
                            icon={
                              isBusy ? (
                                <Progress
                                  kind="spinner"
                                  size="sm"
                                  label="Saving item"
                                />
                              ) : (
                                <Check className="size-3.5" />
                              )
                            }
                          >
                            Save item
                          </Button>
                        </FormActions>
                      }
                    />
                  </Item>
                );
              }

              const activeOpts = hasActiveOptions(product);
              const swatchColors = activeOpts
                ? product.options
                    .map((opt) => opt.color)
                    .filter((hex) => hex !== "")
                    .slice(0, 4)
                : [];

              return (
                <Item
                  as="li"
                  key={product.id}
                  variant="row"
                  className="flex-wrap gap-x-3 gap-y-2 px-3 py-2.5 sm:flex-nowrap"
                  title={
                    <Row
                      gap={2}
                      align="center"
                      wrap
                      className="min-w-0 flex-1"
                    >
                      <Text
                        as="span"
                        size="sm"
                        weight="medium"
                        className="min-w-0 break-words"
                      >
                        {product.name}
                      </Text>
                      {product.category !== "" ? (
                        <Progress
                          kind="badge"
                          variant="secondary"
                          size="sm"
                          className="shrink-0 whitespace-nowrap"
                        >
                          {product.category}
                        </Progress>
                      ) : null}
                      {activeOpts ? (
                        <Progress
                          kind="badge"
                          variant="secondary"
                          size="sm"
                          className="shrink-0 gap-1.5 whitespace-nowrap"
                        >
                          {swatchColors.length > 0 ? (
                            <span className="inline-flex shrink-0 items-center gap-0.5">
                              {swatchColors.map((hex, swatchIndex) => (
                                <OptionColorDot
                                  key={`${hex}-${String(swatchIndex)}`}
                                  color={hex}
                                  size="xs"
                                />
                              ))}
                            </span>
                          ) : null}
                          <span className="whitespace-nowrap">
                            {product.options.length}{" "}
                            {product.options.length === 1
                              ? "option"
                              : "options"}
                          </span>
                        </Progress>
                      ) : null}
                    </Row>
                  }
                  meta={
                    <Text
                      as="span"
                      size="sm"
                      font="mono"
                      tone="muted"
                      className="shrink-0 whitespace-nowrap"
                    >
                      {formatMoney(product.price, currency)}
                    </Text>
                  }
                  actions={
                    <Row gap={1} align="center" wrap={false}>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={!canWrite || index === 0 || busyId !== null}
                        aria-label={`Move ${product.name} up`}
                        onClick={() => {
                          void handleMove(product.id, index, "up");
                        }}
                        icon={<ArrowUp className="size-4" />}
                      />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={
                          !canWrite ||
                          index === products.length - 1 ||
                          busyId !== null
                        }
                        aria-label={`Move ${product.name} down`}
                        onClick={() => {
                          void handleMove(product.id, index, "down");
                        }}
                        icon={<ArrowDown className="size-4" />}
                      />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={!canWrite || busyId !== null}
                        aria-label={`Edit ${product.name}`}
                        onClick={() => startEditing(product)}
                        icon={<Pencil className="size-4" />}
                      />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={!canWrite || busyId !== null}
                        aria-label={`Remove ${product.name}`}
                        onClick={() => {
                          void handleRemove(product.id);
                        }}
                        icon={<Trash2 className="size-4" />}
                      />
                    </Row>
                  }
                />
              );
            })}
          </Stack>
        )}
      </Stack>

      <Overlay
        mode="dialog"
        open={importOpen}
        onOpenChange={(open) => {
          if (!open && !importing) {
            setImportOpen(false);
            setImportError(null);
          }
        }}
        title="Import menu from CSV"
        description="Upload a CSV file or paste rows with columns: Name, Price, Category (optional), Options (optional, separated by |)."
        body={
          <Stack gap={4}>
            <Row gap={2} align="center">
              <Input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv,text/plain"
                className="sr-only"
                aria-label="Choose CSV file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  void handleFileSelected(file);
                  event.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                icon={<Upload className="size-4" />}
              >
                Choose CSV file
              </Button>
              {importFileName ? (
                <Text as="span" size="xs" tone="muted" truncate>
                  {importFileName}
                </Text>
              ) : null}
            </Row>

            <Field
              label="CSV content"
              hint="Example: Matcha Latte,6.50,Drinks,Oat milk (+1.00) (#d97706) | Whole milk"
              control={(field) => (
                <Input
                  {...field}
                  kind="textarea"
                  rows={5}
                  placeholder={
                    "Name,Price,Category,Options\nEspresso,3.50,Drinks,\nMatcha Latte,6.50,Drinks,Oat milk (+1.00) (#d97706) | Whole milk"
                  }
                  value={importCsvText}
                  disabled={importing}
                  onChange={(event) => {
                    setImportCsvText(event.target.value);
                    setImportError(null);
                  }}
                />
              )}
            />

            <Field
              label="Import mode"
              control={(field) => (
                <Choice
                  {...field}
                  inline
                  presentation="radio"
                  value={importMode}
                  disabled={importing}
                  options={[
                    { label: "Append to current menu", value: "append" },
                    {
                      label: `Replace current menu (${String(products.length)} ${products.length === 1 ? "item" : "items"})`,
                      value: "replace",
                    },
                  ]}
                  onValueChange={(value) => {
                    if (value === "append" || value === "replace") {
                      setImportMode(value);
                    }
                  }}
                />
              )}
            />

            {importCsvText.trim() !== "" ? (
              <Stack gap={2}>
                <Text size="xs" font="mono" tone="muted" live>
                  Ready to import {parsedImport.items.length}{" "}
                  {parsedImport.items.length === 1 ? "item" : "items"}
                  {importNewCategoryCount > 0
                    ? ` · ${String(importNewCategoryCount)} new ${importNewCategoryCount === 1 ? "category" : "categories"}`
                    : ""}
                  {importOptionPriceCount > 0
                    ? ` · ${String(importOptionPriceCount)} option price ${importOptionPriceCount === 1 ? "add-on" : "add-ons"}`
                    : ""}
                </Text>
                {parsedImport.errors.length > 0 ? (
                  <Notice tone="warning" layout="inline">
                    Skipped {parsedImport.errors.length}{" "}
                    {parsedImport.errors.length === 1 ? "row" : "rows"}:{" "}
                    {parsedImport.errors
                      .slice(0, 3)
                      .map(
                        (issue) => `Row ${String(issue.row)} (${issue.message})`
                      )
                      .join("; ")}
                    {parsedImport.errors.length > 3 ? "…" : ""}
                  </Notice>
                ) : null}
              </Stack>
            ) : null}

            {importError ? (
              <Notice tone="error" layout="inline">
                {importError}
              </Notice>
            ) : null}
          </Stack>
        }
        actions={
          <FormActions justify="end" gap={2}>
            <Button
              variant="ghost"
              disabled={importing}
              onClick={() => {
                setImportOpen(false);
                setImportError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant={importMode === "replace" ? "destructive" : "accent"}
              disabled={
                !canWrite || importing || parsedImport.items.length === 0
              }
              onClick={() => {
                void handleConfirmImport();
              }}
              icon={
                importing ? (
                  <Progress kind="spinner" size="sm" label="Importing menu" />
                ) : undefined
              }
            >
              {importing
                ? "Importing…"
                : importMode === "replace"
                  ? `Replace with ${String(parsedImport.items.length)} ${parsedImport.items.length === 1 ? "item" : "items"}`
                  : `Import ${String(parsedImport.items.length)} ${parsedImport.items.length === 1 ? "item" : "items"}`}
            </Button>
          </FormActions>
        }
      />
    </Stack>
  );
}
