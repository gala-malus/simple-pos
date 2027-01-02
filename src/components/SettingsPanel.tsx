import { Button } from "@goodwork/ui/components/button";
import { cn } from "@goodwork/ui/cn";
import { Choice } from "@goodwork/ui/components/choice";
import { Field } from "@goodwork/ui/components/field";
import { Form, FormActions } from "@goodwork/ui/components/form";
import { Grid } from "@goodwork/ui/components/grid";
import { Input } from "@goodwork/ui/components/input";
import { Notice } from "@goodwork/ui/components/notice";
import { Overlay } from "@goodwork/ui/components/overlay";
import { Progress } from "@goodwork/ui/components/progress";
import { Row } from "@goodwork/ui/components/row";
import { Stack } from "@goodwork/ui/components/stack";
import { Text } from "@goodwork/ui/components/text";
import type { BackupFile } from "@goodwork/app-sdk";
import {
  Check,
  Download,
  HardDrive,
  ImagePlus,
  Palette,
  QrCode,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  readBackupFile,
  readSettingsFile,
  exportSettingsFile,
  settingsSummary,
  restoreFromBackup,
} from "../backup";
import { saveTextFile, SaveCancelledError } from "../file-save";
import { SyncPanel } from "./SyncPanel";
import { toast } from "../toast";
import { parseFpsIdentifier } from "../fps-qr.js";
import { BRAND_LOGO_SRC } from "../logo-data";
import {
  CUSTOM_CURRENCY_CODE,
  SUPPORTED_CURRENCIES,
  formatMoney,
  normalizeCustomCurrency,
} from "../pos-logic";
import type {
  CustomCurrency,
  LogoMode,
  PaymentSettings,
  RegisterSettings,
  StylingSettings,
} from "../pos-logic";
import {
  DEFAULT_STYLING,
  buildStylingExportFilename,
  getContrastTextColor,
  isTintedCanvasColor,
  normalizeHexColor,
  parseStylingJson,
  serializeStylingJson,
  THEME_PRESETS,
  matchThemePresetId,
} from "../styling-core.js";
import type { ThemePreset } from "../styling-core.js";

interface SettingsPanelProps {
  paymentSettings: PaymentSettings;
  registerSettings: RegisterSettings;
  stylingSettings: StylingSettings;
  canWrite: boolean;
  onSavePaymentSettings: (next: PaymentSettings) => Promise<void>;
  onSaveRegisterSettings: (next: RegisterSettings) => Promise<void>;
  onSaveStylingSettings: (next: StylingSettings) => Promise<void>;
  lastBackupAt: string | null;
  storagePercent: number | null;
  onBackup: () => Promise<{ outcome: "saved" | "shared" | "downloaded"; filename: string }>;
  onRestoreBackup: (backup: BackupFile) => Promise<void>;
}

async function compressLogoFileToDataUrl(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read image file."));
      }
    };
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });

  if (file.type === "image/svg+xml" && rawUrl.length <= 180_000) {
    return rawUrl;
  }

  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxWidth = 480;
      const maxHeight = 160;
      const scale = Math.min(
        1,
        maxWidth / Math.max(1, img.naturalWidth),
        maxHeight / Math.max(1, img.naturalHeight)
      );
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Could not prepare image canvas."));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const webp = canvas.toDataURL("image/webp", 0.9);
      const result = webp.startsWith("data:image/webp")
        ? webp
        : canvas.toDataURL("image/png");
      if (result.length > 195_000) {
        reject(
          new Error(
            "Image is too large after resizing. Try a simpler or smaller logo."
          )
        );
        return;
      }
      resolve(result);
    };
    img.onerror = () =>
      reject(new Error("Could not decode that image file. Try PNG, WebP, or SVG."));
    img.src = rawUrl;
  });
}

function StylingPreviewCard({
  styling,
  currency,
  customCurrency = null,
}: {
  styling: StylingSettings;
  currency: string;
  customCurrency?: CustomCurrency | null;
}) {
  const bg =
    normalizeHexColor(styling.backgroundColor) ||
    DEFAULT_STYLING.backgroundColor;
  const fg =
    normalizeHexColor(styling.textColor) || DEFAULT_STYLING.textColor;
  const accent =
    normalizeHexColor(styling.accentColor) || fg;
  const headerBg = normalizeHexColor(styling.headerColor);
  const tinted = isTintedCanvasColor(bg);
  const onAccent = getContrastTextColor(accent);
  const brandLabel =
    styling.brandName.trim() !== ""
      ? styling.brandName.trim()
      : DEFAULT_STYLING.brandName;

  return (
    <Stack
      gap={0}
      className="border-border-muted overflow-hidden rounded-xl border"
      style={{ backgroundColor: bg, color: fg }}
    >
      <Row
        justify="between"
        align="center"
        gap={3}
        className="px-3 py-2.5"
        style={{
          backgroundColor:
            headerBg !== ""
              ? headerBg
              : tinted
                ? `color-mix(in srgb, ${bg} 52%, #ffffff)`
                : `color-mix(in srgb, ${bg} 92%, ${fg})`,
          borderBottom: `1.5px solid color-mix(in srgb, ${fg} 28%, transparent)`,
        }}
      >
        {styling.logoMode === "default" ? (
          <img
            src={BRAND_LOGO_SRC}
            alt={brandLabel}
            width={480}
            height={135}
            className="h-7 w-auto shrink-0 select-none"
          />
        ) : styling.logoMode === "custom" && styling.logoDataUrl !== "" ? (
          <img
            src={styling.logoDataUrl}
            alt={brandLabel}
            className="h-7 w-auto max-w-44 shrink-0 object-contain select-none"
          />
        ) : (
          <Text as="span" size="sm" weight="semibold" truncate>
            {brandLabel}
          </Text>
        )}
        <Progress
          kind="badge"
          size="sm"
          style={{
            backgroundColor: tinted
              ? `color-mix(in srgb, #ffffff 90%, ${bg})`
              : bg,
            border: `1px solid color-mix(in srgb, ${accent} ${tinted ? "26%" : "55%"}, transparent)`,
            color: fg,
          }}
        >
          Order
        </Progress>
      </Row>
      <Row justify="between" align="center" gap={3} className="p-3">
        <Progress
          kind="badge"
          size="sm"
          className="h-auto rounded-lg px-3 py-1.5"
          style={{
            backgroundColor: tinted
              ? `color-mix(in srgb, ${bg} 55%, #ffffff)`
              : `color-mix(in srgb, ${fg} 5%, ${bg})`,
            border: `1px solid color-mix(in srgb, ${fg} 24%, transparent)`,
            color: fg,
          }}
        >
          Sample item · {formatMoney(6.5, currency, customCurrency)}
        </Progress>
        <Progress
          kind="badge"
          size="sm"
          className="h-auto px-3 py-1 font-semibold"
          style={{
            backgroundColor: tinted
              ? accent
              : `color-mix(in srgb, ${accent} 88%, #000000)`,
            color: onAccent,
          }}
        >
          Complete sale
        </Progress>
      </Row>
    </Stack>
  );
}

export function SettingsPanel({
  paymentSettings,
  registerSettings,
  stylingSettings,
  canWrite,
  onSavePaymentSettings,
  onSaveRegisterSettings,
  onSaveStylingSettings,
  lastBackupAt,
  storagePercent,
  onBackup,
  onRestoreBackup,
}: SettingsPanelProps) {
  // General / Display state
  const [currencyDraft, setCurrencyDraft] = useState(registerSettings.currency);
  const [customCodeDraft, setCustomCodeDraft] = useState(
    registerSettings.customCurrency?.code ?? ""
  );
  const [customSymbolDraft, setCustomSymbolDraft] = useState(
    registerSettings.customCurrency?.symbol ?? ""
  );
  const [customDecimalsDraft, setCustomDecimalsDraft] = useState(
    registerSettings.customCurrency?.decimals ?? 2
  );
  const [hideAllDraft, setHideAllDraft] = useState(
    registerSettings.hideAllCategory
  );
  const [savingRegister, setSavingRegister] = useState(false);
  const [registerNotice, setRegisterNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  // Payment state
  const [fpsEnabled, setFpsEnabled] = useState(paymentSettings.fpsEnabled);
  const [fpsId, setFpsId] = useState(paymentSettings.fpsId);
  const [fpsIdError, setFpsIdError] = useState<string | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  // Backup state
  const [backingUp, setBackingUp] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreFileName, setRestoreFileName] = useState<string | null>(null);
  const [restoreBackup, setRestoreBackup] = useState<BackupFile | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  function resetRestoreDialog() {
    setRestoreOpen(false);
    setRestoreBackup(null);
    setRestoreFileName(null);
    setRestoreError(null);
  }

  async function handleBackup() {
    setBackingUp(true);
    setBackupNotice(null);
    try {
      const { outcome, filename } = await onBackup();
      const message =
        outcome === "saved"
          ? `Backup saved to ${filename}.`
          : outcome === "shared"
            ? `Backup ready — ${filename}.`
            : `Backup downloaded as ${filename}.`;
      setBackupNotice({ tone: "success", text: message });
      toast(message, "success");
    } catch (error) {
      if ((error as { name?: string })?.name !== "AbortError") {
        const message =
          error instanceof Error ? error.message : "Backup failed.";
        setBackupNotice({ tone: "error", text: message });
        toast(message, "error");
      }
    } finally {
      setBackingUp(false);
    }
  }

  async function handleRestoreFileChosen(file: File | undefined | null) {
    if (!file) return;
    setRestoreError(null);
    setRestoreBackup(null);
    setRestoreFileName(file.name);
    try {
      const backup = await readBackupFile(file);
      setRestoreBackup(backup);
    } catch (error) {
      setRestoreError(
        error instanceof Error ? error.message : "That file is not a Simple POS backup."
      );
    }
  }

  async function handleConfirmRestore() {
    if (!restoreBackup) return;
    setRestoringBackup(true);
    try {
      await onRestoreBackup(restoreBackup);
      setBackupNotice({
        tone: "success",
        text: `Restored backup from ${new Date(restoreBackup.exportedAt).toLocaleString()}.`,
      });
      resetRestoreDialog();
    } catch (error) {
      setRestoreError(
        error instanceof Error ? error.message : "Restore failed."
      );
    } finally {
      setRestoringBackup(false);
    }
  }

  // Styling state
  const [bgDraft, setBgDraft] = useState(stylingSettings.backgroundColor);
  const [fgDraft, setFgDraft] = useState(stylingSettings.textColor);
  const [accentDraft, setAccentDraft] = useState(
    stylingSettings.accentColor || stylingSettings.textColor
  );
  const [headerDraft, setHeaderDraft] = useState(stylingSettings.headerColor);
  const [brandDraft, setBrandDraft] = useState(stylingSettings.brandName);
  const [logoModeDraft, setLogoModeDraft] = useState<LogoMode>(
    stylingSettings.logoMode
  );
  const [logoDataDraft, setLogoDataDraft] = useState(
    stylingSettings.logoDataUrl
  );
  const [stylingError, setStylingError] = useState<string | null>(null);
  const [savingStyling, setSavingStyling] = useState(false);
  const [stylingNotice, setStylingNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  // Import settings dialog state
  const [importOpen, setImportOpen] = useState(false);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importBackup, setImportBackup] = useState<BackupFile | null>(null);
  const [importingSettings, setImportingSettings] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const settingsInputRef = useRef<HTMLInputElement>(null);

  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCurrencyDraft(registerSettings.currency);
    setCustomCodeDraft(registerSettings.customCurrency?.code ?? "");
    setCustomSymbolDraft(registerSettings.customCurrency?.symbol ?? "");
    setCustomDecimalsDraft(registerSettings.customCurrency?.decimals ?? 2);
    setHideAllDraft(registerSettings.hideAllCategory);
  }, [registerSettings.currency, registerSettings.customCurrency, registerSettings.hideAllCategory]);

  useEffect(() => {
    setFpsEnabled(paymentSettings.fpsEnabled);
    setFpsId(paymentSettings.fpsId);
  }, [paymentSettings.fpsEnabled, paymentSettings.fpsId]);

  useEffect(() => {
    setBgDraft(stylingSettings.backgroundColor);
    setFgDraft(stylingSettings.textColor);
    setAccentDraft(stylingSettings.accentColor || stylingSettings.textColor);
    setHeaderDraft(stylingSettings.headerColor);
    setBrandDraft(stylingSettings.brandName);
    setLogoModeDraft(stylingSettings.logoMode);
    setLogoDataDraft(stylingSettings.logoDataUrl);
  }, [stylingSettings]);

  const trimmedId = fpsId.trim();
  const parsedDraft =
    trimmedId !== "" ? parseFpsIdentifier(trimmedId) : null;
  const savedParsed =
    paymentSettings.fpsEnabled && paymentSettings.fpsId.trim() !== ""
      ? parseFpsIdentifier(paymentSettings.fpsId)
      : null;

  const isCustomDraft = currencyDraft === CUSTOM_CURRENCY_CODE;
  const customDraft = {
    code: customCodeDraft,
    decimals: customDecimalsDraft,
    symbol: customSymbolDraft,
  };
  const normalizedCustomDraft = normalizeCustomCurrency(customDraft);
  const customDraftDirty =
    isCustomDraft &&
    (customCodeDraft !== (registerSettings.customCurrency?.code ?? "") ||
      customSymbolDraft !== (registerSettings.customCurrency?.symbol ?? "") ||
      customDecimalsDraft !==
        (registerSettings.customCurrency?.decimals ?? 2));

  const isRegisterDirty =
    currencyDraft !== registerSettings.currency ||
    customDraftDirty ||
    hideAllDraft !== registerSettings.hideAllCategory;

  const isPaymentDirty =
    fpsEnabled !== paymentSettings.fpsEnabled ||
    trimmedId !== paymentSettings.fpsId.trim();

  async function handleRegisterSubmit() {
    if (!canWrite || savingRegister) {
      return;
    }
    setRegisterNotice(null);
    if (isCustomDraft && normalizedCustomDraft === null) {
      setRegisterNotice({
        message:
          "Enter a custom currency code (1–6 letters or numbers) and a symbol.",
        tone: "error",
      });
      return;
    }
    setSavingRegister(true);
    try {
      await onSaveRegisterSettings({
        currency: currencyDraft,
        customCurrency: isCustomDraft ? normalizedCustomDraft : null,
        hideAllCategory: hideAllDraft,
      });
      setRegisterNotice({
        message: `Display settings saved (${isCustomDraft ? (normalizedCustomDraft?.code ?? "custom") : currencyDraft}${hideAllDraft ? ' · "All" category hidden' : ""}).`,
        tone: "success",
      });
    } catch (error) {
      setRegisterNotice({
        message:
          error instanceof Error
            ? error.message
            : "Could not save display settings. Try again.",
        tone: "error",
      });
    } finally {
      setSavingRegister(false);
    }
  }

  const normalizedBg = normalizeHexColor(bgDraft);
  const normalizedFg = normalizeHexColor(fgDraft);
  const normalizedAccent = normalizeHexColor(accentDraft);
  const normalizedHeader =
    headerDraft.trim() === "" ? "" : normalizeHexColor(headerDraft);

  const draftColors = {
    backgroundColor: normalizedBg || stylingSettings.backgroundColor,
    textColor: normalizedFg || stylingSettings.textColor,
    accentColor: normalizedAccent || normalizedFg || stylingSettings.textColor,
  };
  const draftStyling: StylingSettings = {
    ...draftColors,
    brandName: brandDraft.trim() || DEFAULT_STYLING.brandName,
    headerColor: normalizedHeader,
    logoDataUrl: logoModeDraft === "custom" ? logoDataDraft : "",
    logoMode:
      logoModeDraft === "custom" && logoDataDraft === ""
        ? "default"
        : logoModeDraft,
    themeId: matchThemePresetId(draftColors as StylingSettings),
  };

  const isStylingDirty =
    bgDraft.trim().toLowerCase() !== stylingSettings.backgroundColor ||
    fgDraft.trim().toLowerCase() !== stylingSettings.textColor ||
    accentDraft.trim().toLowerCase() !==
      (stylingSettings.accentColor || stylingSettings.textColor) ||
    headerDraft.trim().toLowerCase() !== stylingSettings.headerColor ||
    brandDraft.trim() !== stylingSettings.brandName ||
    logoModeDraft !== stylingSettings.logoMode ||
    logoDataDraft !== stylingSettings.logoDataUrl;

  const isDefaultStyling =
    stylingSettings.backgroundColor === DEFAULT_STYLING.backgroundColor &&
    stylingSettings.textColor === DEFAULT_STYLING.textColor &&
    stylingSettings.accentColor === DEFAULT_STYLING.accentColor &&
    stylingSettings.themeId === DEFAULT_STYLING.themeId &&
    stylingSettings.headerColor === DEFAULT_STYLING.headerColor &&
    stylingSettings.brandName === DEFAULT_STYLING.brandName &&
    stylingSettings.logoMode === DEFAULT_STYLING.logoMode &&
    !isStylingDirty;

  async function handlePaymentSubmit() {
    if (!canWrite || savingPayment) {
      return;
    }
    setPaymentNotice(null);

    if (fpsEnabled) {
      const checked = parseFpsIdentifier(fpsId);
      if (!checked.ok) {
        setFpsIdError(checked.error);
        return;
      }
      setFpsIdError(null);
      setSavingPayment(true);
      try {
        await onSavePaymentSettings({
          fpsEnabled: true,
          fpsId: trimmedId,
        });
        setPaymentNotice({
          message: `FPS QR payment enabled (${checked.displayLabel}: ${checked.value}).`,
          tone: "success",
        });
      } catch (error) {
        setPaymentNotice({
          message:
            error instanceof Error
              ? error.message
              : "Could not save payment settings. Try again.",
          tone: "error",
        });
      } finally {
        setSavingPayment(false);
      }
      return;
    }

    setFpsIdError(null);
    setSavingPayment(true);
    try {
      await onSavePaymentSettings({
        fpsEnabled: false,
        fpsId: trimmedId,
      });
      setPaymentNotice({
        message: "FPS QR payment disabled.",
        tone: "success",
      });
    } catch (error) {
      setPaymentNotice({
        message:
          error instanceof Error
            ? error.message
            : "Could not save payment settings. Try again.",
        tone: "error",
      });
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleStylingSubmit() {
    if (!canWrite || savingStyling) {
      return;
    }
    setStylingNotice(null);

    if (normalizedBg === "") {
      setStylingError(
        "Enter a valid hex background colour (for example #ffffff)."
      );
      return;
    }
    if (normalizedFg === "") {
      setStylingError(
        "Enter a valid hex text colour (for example #1f2937)."
      );
      return;
    }
    if (normalizedAccent === "") {
      setStylingError(
        "Enter a valid hex accent colour (for example #f94144)."
      );
      return;
    }
    if (headerDraft.trim() !== "" && normalizedHeader === "") {
      setStylingError(
        "Enter a valid hex header colour, or clear it to match automatically."
      );
      return;
    }
    if (logoModeDraft === "custom" && logoDataDraft === "") {
      setStylingError(
        "Upload a logo image, or choose Default logo or Text only."
      );
      return;
    }

    setStylingError(null);
    setSavingStyling(true);
    try {
      await onSaveStylingSettings({
        accentColor: normalizedAccent || normalizedFg,
        backgroundColor: normalizedBg,
        brandName: brandDraft.trim() || DEFAULT_STYLING.brandName,
        headerColor: normalizedHeader,
        logoDataUrl: logoModeDraft === "custom" ? logoDataDraft : "",
        logoMode: logoModeDraft,
        textColor: normalizedFg,
        themeId: matchThemePresetId({
          accentColor: normalizedAccent || normalizedFg,
          backgroundColor: normalizedBg,
          textColor: normalizedFg,
        } as StylingSettings),
      });
      setStylingNotice({
        message: "Styling saved and applied across the POS.",
        tone: "success",
      });
    } catch (error) {
      setStylingError(
        error instanceof Error
          ? error.message
          : "Could not save styling. Try again."
      );
    } finally {
      setSavingStyling(false);
    }
  }

  async function handleLogoFileChange(file: File | undefined) {
    if (!file) {
      return;
    }
    setStylingError(null);
    setStylingNotice(null);
    try {
      const compressed = await compressLogoFileToDataUrl(file);
      setLogoDataDraft(compressed);
      setLogoModeDraft("custom");
    } catch (error) {
      setStylingError(
        error instanceof Error ? error.message : "Could not load logo image."
      );
    }
  }

  function applyThemePreset(preset: ThemePreset) {
    setBgDraft(preset.backgroundColor);
    setFgDraft(preset.textColor);
    setAccentDraft(preset.accentColor);
    setHeaderDraft("");
    setStylingError(null);
    setStylingNotice(null);
  }

  function handleResetDefaultDraft() {
    setBgDraft(DEFAULT_STYLING.backgroundColor);
    setFgDraft(DEFAULT_STYLING.textColor);
    setAccentDraft(DEFAULT_STYLING.accentColor);
    setHeaderDraft(DEFAULT_STYLING.headerColor);
    setBrandDraft(DEFAULT_STYLING.brandName);
    setLogoModeDraft(DEFAULT_STYLING.logoMode);
    setLogoDataDraft("");
    setStylingError(null);
    setStylingNotice(null);
  }

  async function handleExportSettings() {
    try {
      const { filename } = await exportSettingsFile();
      const message = `Exported settings to ${filename}.`;
      toast(message, "success");
      setBackupNotice({ tone: "success", text: message });
    } catch (error) {
      if (error instanceof SaveCancelledError) return;
      const message =
        error instanceof Error ? error.message : "Could not export settings.";
      toast(message, "error");
    }
  }

  function openImportDialog() {
    setImportFileName(null);
    setImportBackup(null);
    setImportError(null);
    setImportOpen(true);
  }

  async function handleImportFileSelected(file: File | undefined) {
    if (!file) {
      return;
    }
    setImportError(null);
    setImportBackup(null);
    setImportFileName(file.name);
    try {
      const backup = await readSettingsFile(file);
      setImportBackup(backup);
    } catch (error) {
      setImportError(
        error instanceof Error ? error.message : "Could not read that file."
      );
    }
  }

  async function handleConfirmImportSettings() {
    if (!canWrite || importingSettings || !importBackup) {
      return;
    }
    setImportingSettings(true);
    setImportError(null);
    try {
      const result = await restoreFromBackup(importBackup);
      const message = `Imported settings: ${result.imported.join(", ")}.`;
      toast(message, "success");
      setBackupNotice({ tone: "success", text: message });
      resetRestoreDialogForSettings();
    } catch (error) {
      setImportError(
        error instanceof Error ? error.message : "Could not import settings."
      );
    } finally {
      setImportingSettings(false);
    }
  }

  function resetRestoreDialogForSettings() {
    setImportOpen(false);
    setImportBackup(null);
    setImportFileName(null);
    setImportError(null);
  }

  return (
    <Stack pad={4} gap={4} grow>
      <Stack gap={0}>
        <Text as="h2" size="base" weight="semibold">
          Settings
        </Text>
        <Text size="xs" tone="muted">
          Configure display preferences, payment options, and styling for this
          POS.
        </Text>
      </Stack>

      <Stack
        as="section"
        gap={4}
        pad={4}
        aria-label="Display"
        className="border-border-muted bg-muted/40 rounded-xl border"
      >
        <Row justify="between" align="center" gap={3}>
          <Row gap={2} align="center">
            <SlidersHorizontal
              className="text-muted-foreground size-4"
              aria-hidden="true"
            />
            <Text as="h3" size="base" weight="semibold">
              Display
            </Text>
          </Row>
          <Progress kind="badge" variant="secondary" size="sm">
            {formatMoney(12.5, currencyDraft, isCustomDraft ? normalizedCustomDraft : null)}
          </Progress>
        </Row>

        <Form
          layout="stack"
          onSubmit={() => {
            void handleRegisterSubmit();
          }}
          fields={
            <Stack gap={4}>
              <Field
                label="Display currency"
                hint="Controls how prices and order totals are formatted across the POS."
                control={(field) => (
                  <Choice
                    {...field}
                    options={[
                      ...SUPPORTED_CURRENCIES.map((entry) => ({
                        label: entry.label,
                        value: entry.code,
                      })),
                      {
                        label: "Custom currency…",
                        value: CUSTOM_CURRENCY_CODE,
                      },
                    ]}
                    value={currencyDraft}
                    disabled={!canWrite || savingRegister}
                    onValueChange={(value) => {
                      if (value !== null) {
                        setCurrencyDraft(value);
                        setRegisterNotice(null);
                      }
                    }}
                  />
                )}
              />

              {isCustomDraft ? (
                <Grid cols={{ base: 1, sm: 3 }} gap={3}>
                  <Field
                    label="Currency code"
                    hint="1–6 letters or numbers."
                    control={(field) => (
                      <Input
                        {...field}
                        kind="text"
                        placeholder="e.g. NZD"
                        value={customCodeDraft}
                        disabled={!canWrite || savingRegister}
                        onChange={(event) => {
                          setCustomCodeDraft(event.target.value);
                          setRegisterNotice(null);
                        }}
                      />
                    )}
                  />
                  <Field
                    label="Symbol"
                    hint="Up to 8 characters."
                    control={(field) => (
                      <Input
                        {...field}
                        kind="text"
                        placeholder="e.g. NZ$"
                        value={customSymbolDraft}
                        disabled={!canWrite || savingRegister}
                        onChange={(event) => {
                          setCustomSymbolDraft(event.target.value);
                          setRegisterNotice(null);
                        }}
                      />
                    )}
                  />
                  <Field
                    label="Decimals"
                    hint="Digits after the separator."
                    control={(field) => (
                      <Choice
                        {...field}
                        options={[
                          { label: "0", value: "0" },
                          { label: "1", value: "1" },
                          { label: "2", value: "2" },
                        ]}
                        value={String(customDecimalsDraft)}
                        disabled={!canWrite || savingRegister}
                        onValueChange={(value) => {
                          if (value !== null) {
                            setCustomDecimalsDraft(Number(value));
                            setRegisterNotice(null);
                          }
                        }}
                      />
                    )}
                  />
                </Grid>
              ) : null}

              <Row
                justify="between"
                align="center"
                gap={3}
                className="border-border-muted bg-card/60 rounded-lg border p-3"
              >
                <Stack gap={0}>
                  <Text as="span" size="sm" weight="medium">
                    Remove &ldquo;All&rdquo; category
                  </Text>
                  <Text as="span" size="xs" tone="muted">
                    Hide the &ldquo;All&rdquo; filter tab on the Order panel and
                    start directly on the first category.
                  </Text>
                </Stack>
                <Input
                  kind="toggle"
                  checked={hideAllDraft}
                  disabled={!canWrite || savingRegister}
                  aria-label='Remove "All" category'
                  onCheckedChange={(checked) => {
                    setHideAllDraft(checked === true);
                    setRegisterNotice(null);
                  }}
                />
              </Row>
            </Stack>
          }
          actions={
            <FormActions justify="end">
              <Button
                type="submit"
                variant="accent"
                disabled={!canWrite || savingRegister || !isRegisterDirty}
                icon={
                  savingRegister ? (
                    <Progress
                      kind="spinner"
                      size="sm"
                      label="Saving display settings"
                    />
                  ) : (
                    <Check className="size-4" />
                  )
                }
              >
                {savingRegister ? "Saving…" : "Save display settings"}
              </Button>
            </FormActions>
          }
        />

        {registerNotice ? (
          <Notice tone={registerNotice.tone} layout="inline">
            {registerNotice.message}
          </Notice>
        ) : null}
      </Stack>

      <Stack
        as="section"
        gap={4}
        pad={4}
        aria-label="Styling"
        className="border-border-muted bg-muted/40 rounded-xl border"
      >
        <Row justify="between" align="center" gap={3} wrap>
          <Row gap={2} align="center">
            <Palette
              className="text-muted-foreground size-4"
              aria-hidden="true"
            />
            <Text as="h3" size="base" weight="semibold">
              Styling
            </Text>
          </Row>

        </Row>

        <StylingPreviewCard
          styling={draftStyling}
          currency={currencyDraft}
          customCurrency={isCustomDraft ? normalizedCustomDraft : null}
        />

        <Row gap={2} align="center" wrap>
          {THEME_PRESETS.map((preset) => {
            const active = draftStyling.themeId === preset.id;
            return (
              <Button
                key={preset.id}
                type="button"
                variant={active ? "accent" : "outline"}
                size="sm"
                disabled={!canWrite || savingStyling}
                onClick={() => applyThemePreset(preset)}
                icon={
                  <span
                    aria-hidden="true"
                    className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border"
                    style={{
                      backgroundColor: preset.backgroundColor,
                      borderColor: "color-mix(in srgb, #1f2937 25%, transparent)",
                    }}
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${preset.accentColor} 88%, #000000)`,
                      }}
                    />
                  </span>
                }
              >
                {preset.label}
              </Button>
            );
          })}
          <Text as="span" size="xs" tone="muted">
            Quick themes — one tap, then Save styling.
          </Text>
        </Row>

        <Form
          layout="stack"
          onSubmit={() => {
            void handleStylingSubmit();
          }}
          fields={
            <Stack gap={4}>
              <Grid cols={{ base: 1, sm: 2 }} gap={3}>
                <Field
                  label="Background colour"
                  control={(field) => (
                    <Row gap={2} align="center" wrap={false}>
                      <Input
                        type="color"
                        aria-label="Pick background colour"
                        value={normalizedBg || DEFAULT_STYLING.backgroundColor}
                        disabled={!canWrite || savingStyling}
                        onChange={(event) => {
                          setBgDraft(event.target.value);
                          setStylingError(null);
                          setStylingNotice(null);
                        }}
                        className="h-9 w-11 shrink-0 cursor-pointer p-1"
                      />
                      <Input
                        {...field}
                        kind="text"
                        placeholder="#ffffff"
                        value={bgDraft}
                        disabled={!canWrite || savingStyling}
                        onChange={(event) => {
                          setBgDraft(event.target.value);
                          setStylingError(null);
                          setStylingNotice(null);
                        }}
                      />
                    </Row>
                  )}
                />

                <Field
                  label="Text colour"
                  control={(field) => (
                    <Row gap={2} align="center" wrap={false}>
                      <Input
                        type="color"
                        aria-label="Pick text colour"
                        value={normalizedFg || DEFAULT_STYLING.textColor}
                        disabled={!canWrite || savingStyling}
                        onChange={(event) => {
                          setFgDraft(event.target.value);
                          setStylingError(null);
                          setStylingNotice(null);
                        }}
                        className="h-9 w-11 shrink-0 cursor-pointer p-1"
                      />
                      <Input
                        {...field}
                        kind="text"
                        placeholder="#1f2937"
                        value={fgDraft}
                        disabled={!canWrite || savingStyling}
                        onChange={(event) => {
                          setFgDraft(event.target.value);
                          setStylingError(null);
                          setStylingNotice(null);
                        }}
                      />
                    </Row>
                  )}
                />

                <Field
                  label="Accent colour"
                  hint="Buttons, links, and the active tab. Keep it distinct from the text colour."
                  control={(field) => (
                    <Row gap={2} align="center" wrap={false}>
                      <Input
                        type="color"
                        aria-label="Pick accent colour"
                        value={
                          normalizedAccent ||
                          normalizedFg ||
                          DEFAULT_STYLING.accentColor
                        }
                        disabled={!canWrite || savingStyling}
                        onChange={(event) => {
                          setAccentDraft(event.target.value);
                          setStylingError(null);
                          setStylingNotice(null);
                        }}
                        className="h-9 w-11 shrink-0 cursor-pointer p-1"
                      />
                      <Input
                        {...field}
                        kind="text"
                        placeholder="#f94144"
                        value={accentDraft}
                        disabled={!canWrite || savingStyling}
                        onChange={(event) => {
                          setAccentDraft(event.target.value);
                          setStylingError(null);
                          setStylingNotice(null);
                        }}
                      />
                    </Row>
                  )}
                />

                <Field
                  label="Header colour (optional)"
                  hint="Leave blank to tint automatically."
                  control={(field) => (
                    <Row gap={2} align="center" wrap={false}>
                      <Input
                        type="color"
                        aria-label="Pick header background colour"
                        value={
                          normalizedHeader ||
                          normalizedBg ||
                          DEFAULT_STYLING.backgroundColor
                        }
                        disabled={!canWrite || savingStyling}
                        onChange={(event) => {
                          setHeaderDraft(event.target.value);
                          setStylingError(null);
                          setStylingNotice(null);
                        }}
                        className="h-9 w-11 shrink-0 cursor-pointer p-1"
                      />
                      <Input
                        {...field}
                        kind="text"
                        placeholder="Auto"
                        value={headerDraft}
                        disabled={!canWrite || savingStyling}
                        onChange={(event) => {
                          setHeaderDraft(event.target.value);
                          setStylingError(null);
                          setStylingNotice(null);
                        }}
                      />
                      {headerDraft.trim() !== "" ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          disabled={!canWrite || savingStyling}
                          onClick={() => {
                            setHeaderDraft("");
                            setStylingError(null);
                          }}
                        >
                          Auto
                        </Button>
                      ) : null}
                    </Row>
                  )}
                />
              </Grid>

              <Grid cols={{ base: 1, sm: 2 }} gap={3}>
                <Field
                  label="Brand name"
                  hint="Shown in the header when using Text only, and as logo alt text."
                  control={(field) => (
                    <Input
                      {...field}
                      kind="text"
                      placeholder="Simple POS"
                      value={brandDraft}
                      disabled={!canWrite || savingStyling}
                      onChange={(event) => {
                        setBrandDraft(event.target.value);
                        setStylingError(null);
                        setStylingNotice(null);
                      }}
                    />
                  )}
                />

                <Field
                  label="Header logo"
                  control={(field) => (
                    <Stack gap={2}>
                      <Choice
                        {...field}
                        options={[
                          { label: "Default logo", value: "default" },
                          { label: "Custom uploaded logo", value: "custom" },
                          { label: "Text only (brand name)", value: "none" },
                        ]}
                        value={logoModeDraft}
                        disabled={!canWrite || savingStyling}
                        onValueChange={(value) => {
                          if (
                            value === "default" ||
                            value === "custom" ||
                            value === "none"
                          ) {
                            setLogoModeDraft(value);
                            setStylingError(null);
                            setStylingNotice(null);
                          }
                        }}
                      />
                      {logoModeDraft === "custom" ? (
                        <Row gap={2} align="center">
                          <Input
                            ref={logoInputRef}
                            type="file"
                            accept="image/png,image/webp,image/jpeg,image/svg+xml,image/gif"
                            className="sr-only"
                            aria-label="Choose custom logo image"
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              void handleLogoFileChange(file);
                              event.target.value = "";
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!canWrite || savingStyling}
                            onClick={() => logoInputRef.current?.click()}
                            icon={<ImagePlus className="size-4" />}
                          >
                            {logoDataDraft !== ""
                              ? "Replace logo image"
                              : "Upload logo image"}
                          </Button>
                          {logoDataDraft !== "" ? (
                            <Text as="span" size="xs" tone="muted">
                              Logo ready
                            </Text>
                          ) : null}
                        </Row>
                      ) : null}
                    </Stack>
                  )}
                />
              </Grid>

              {stylingError ? (
                <Notice tone="error" layout="inline">
                  {stylingError}
                </Notice>
              ) : null}
            </Stack>
          }
          actions={
            <FormActions justify="end" gap={2}>
              <Button
                type="button"
                variant="ghost"
                disabled={!canWrite || savingStyling || isDefaultStyling}
                onClick={handleResetDefaultDraft}
                icon={<RotateCcw className="size-4" />}
              >
                Reset to default
              </Button>
              <Button
                type="submit"
                variant="accent"
                disabled={!canWrite || savingStyling || !isStylingDirty}
                icon={
                  savingStyling ? (
                    <Progress
                      kind="spinner"
                      size="sm"
                      label="Saving styling"
                    />
                  ) : (
                    <Check className="size-4" />
                  )
                }
              >
                {savingStyling ? "Saving…" : "Save styling"}
              </Button>
            </FormActions>
          }
        />

        {stylingNotice ? (
          <Notice tone={stylingNotice.tone} layout="inline">
            {stylingNotice.message}
          </Notice>
        ) : null}
      </Stack>

      <Stack
        as="section"
        gap={4}
        pad={4}
        aria-label="Payment"
        className="border-border-muted bg-muted/40 rounded-xl border"
      >
        <Row justify="between" align="center" gap={3}>
          <Row gap={2} align="center">
            <QrCode
              className="text-muted-foreground size-4"
              aria-hidden="true"
            />
            <Text as="h3" size="base" weight="semibold">
              Payment
            </Text>
          </Row>
          {savedParsed && savedParsed.ok ? (
            <Progress kind="badge" variant="secondary" size="sm">
              FPS active
            </Progress>
          ) : null}
        </Row>

        <Form
          layout="stack"
          onSubmit={() => {
            void handlePaymentSubmit();
          }}
          fields={
            <Stack gap={4}>
              <Row
                justify="between"
                align="center"
                gap={3}
                className="border-border-muted bg-card/60 rounded-lg border p-3"
              >
                <Stack gap={0}>
                  <Text as="span" size="sm" weight="medium">
                    FPS QR Code
                  </Text>
                  <Text as="span" size="xs" tone="muted">
                    Allow generating a Hong Kong FPS QR code with the order
                    amount under Current order.
                  </Text>
                </Stack>
                <Input
                  kind="toggle"
                  checked={fpsEnabled}
                  disabled={!canWrite || savingPayment}
                  aria-label="Enable FPS QR payment"
                  onCheckedChange={(checked) => {
                    const next = checked === true;
                    setFpsEnabled(next);
                    if (!next) {
                      setFpsIdError(null);
                    }
                    setPaymentNotice(null);
                  }}
                />
              </Row>

              {fpsEnabled ? (
                <Stack gap={2}>
                  <Field
                    label="FPS ID"
                    hint="Enter your 7–9 digit FPS ID, Hong Kong mobile number (+852), or FPS-registered email."
                    error={fpsIdError}
                    control={(field) => (
                      <Input
                        {...field}
                        kind="text"
                        placeholder="e.g. 123456789"
                        value={fpsId}
                        disabled={!canWrite || savingPayment}
                        onChange={(event) => {
                          const next = event.target.value;
                          setFpsId(next);
                          setPaymentNotice(null);
                          if (fpsIdError !== null) {
                            const checked = parseFpsIdentifier(next);
                            setFpsIdError(checked.ok ? null : checked.error);
                          }
                        }}
                      />
                    )}
                  />
                  {parsedDraft && parsedDraft.ok ? (
                    <Row gap={2} align="center">
                      <Progress kind="badge" variant="secondary" size="sm">
                        {parsedDraft.displayLabel}
                      </Progress>
                      <Text as="span" size="xs" font="mono" tone="muted">
                        {parsedDraft.value}
                      </Text>
                    </Row>
                  ) : null}
                </Stack>
              ) : null}
            </Stack>
          }
          actions={
            <FormActions justify="end">
              <Button
                type="submit"
                variant="accent"
                disabled={!canWrite || savingPayment || !isPaymentDirty}
                icon={
                  savingPayment ? (
                    <Progress
                      kind="spinner"
                      size="sm"
                      label="Saving payment settings"
                    />
                  ) : (
                    <Check className="size-4" />
                  )
                }
              >
                {savingPayment ? "Saving…" : "Save payment settings"}
              </Button>
            </FormActions>
          }
        />

        {paymentNotice ? (
          <Notice tone={paymentNotice.tone} layout="inline">
            {paymentNotice.message}
          </Notice>
        ) : null}
      </Stack>

      <Overlay
        mode="dialog"
        open={importOpen}
        onOpenChange={(open) => {
          if (!open && !importingSettings) {
            setImportOpen(false);
            setImportError(null);
          }
        }}
        title="Import settings"
        description="Upload a settings file exported from Simple POS. Only settings change — items, categories, and sales stay untouched."
        body={
          <Stack gap={4}>
            <Row gap={2} align="center">
              <Input
                ref={settingsInputRef}
                type="file"
                accept=".json,application/json"
                className="sr-only"
                aria-label="Choose settings file"
                onChange={(event) => {
                  void handleImportFileSelected(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={importingSettings}
                onClick={() => settingsInputRef.current?.click()}
                icon={<Upload className="size-4" />}
              >
                Choose settings file
              </Button>
              {importFileName ? (
                <Text as="span" size="xs" tone="muted" truncate>
                  {importFileName}
                </Text>
              ) : null}
            </Row>

            {importBackup ? (
              <Stack gap={3}>
                {(() => {
                  const s = settingsSummary(importBackup);
                  const rows: Array<[string, string]> = [];
                  if (s.brandName !== null) rows.push(["Shop name", s.brandName]);
                  if (s.currency !== null) rows.push(["Currency", s.currency]);
                  if (s.fpsEnabled !== null)
                    rows.push(["FPS QR", s.fpsEnabled ? "On" : "Off"]);
                  return (
                    <>
                      {rows.length > 0 ? (
                        <Stack
                          gap={2}
                          pad={3}
                          className="border-border-muted bg-raised rounded-lg border"
                        >
                          {rows.map(([label, value]) => (
                            <Row
                              key={label}
                              justify="between"
                              align="center"
                              gap={3}
                            >
                              <Text size="xs" tone="muted">
                                {label}
                              </Text>
                              <Text size="xs" weight="medium">
                                {value}
                              </Text>
                            </Row>
                          ))}
                        </Stack>
                      ) : null}
                      {s.styling ? (
                        <StylingPreviewCard
                          styling={s.styling}
                          currency={s.currency ?? currencyDraft}
                          customCurrency={s.customCurrency}
                        />
                      ) : null}
                    </>
                  );
                })()}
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
              type="button"
              variant="ghost"
              size="sm"
              disabled={importingSettings}
              onClick={() => {
                setImportOpen(false);
                setImportError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="accent"
              size="sm"
              disabled={!canWrite || importingSettings || !importBackup}
              onClick={() => {
                void handleConfirmImportSettings();
              }}
              icon={
                importingSettings ? (
                  <Progress
                    kind="spinner"
                    size="sm"
                    label="Applying imported settings"
                  />
                ) : (
                  <Check className="size-4" />
                )
              }
            >
              {importingSettings ? "Applying…" : "Apply settings"}
            </Button>
          </FormActions>
        }
      />

      <SyncPanel />

      <Stack
        as="section"
        gap={4}
        pad={4}
        aria-label="Data & backup"
        className="border-border-muted bg-muted/40 rounded-xl border"
      >
        <Row justify="between" align="center" gap={3}>
          <Row gap={2} align="center">
            <HardDrive
              className="text-muted-foreground size-4"
              aria-hidden="true"
            />
            <Text as="h3" size="base" weight="semibold">
              Data & backup
            </Text>
          </Row>
        </Row>
        <Text size="xs" tone="muted">
          All data lives in this browser. Download a backup file regularly —
          clearing browser data erases sales history.
        </Text>

        <Stack
          gap={3}
          pad={3}
          className="border-border-muted bg-raised rounded-lg border"
        >
          <Row justify="between" align="center" gap={3}>
            <Text size="xs" tone="muted">
              Last backup
            </Text>
            {lastBackupAt ? (
              <Text size="xs" weight="medium">
                {new Date(lastBackupAt).toLocaleString()}
              </Text>
            ) : (
              <Text size="xs" weight="medium" className="text-amber-700">
                Never
              </Text>
            )}
          </Row>
          {storagePercent != null ? (
            <Stack gap={1}>
              <Row justify="between" align="center" gap={3}>
                <Text size="xs" tone="muted">
                  Browser storage used
                </Text>
                <Text size="xs" weight="medium">
                  {storagePercent}%
                </Text>
              </Row>
              <div className="bg-muted h-2 overflow-hidden rounded-full">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, storagePercent)}%`,
                    background:
                      storagePercent >= 80
                        ? "var(--destructive)"
                        : "var(--primary)",
                  }}
                />
              </div>
            </Stack>
          ) : null}
        </Stack>

        <Row gap={2} align="center">
          <Button
            variant="accent"
            size="sm"
            disabled={backingUp || !canWrite}
            icon={
              backingUp ? (
                <Progress kind="spinner" size="sm" label="Creating backup" />
              ) : (
                <Download className="size-4" />
              )
            }
            onClick={() => {
              void handleBackup();
            }}
          >
            {backingUp ? "Backing up…" : "Download backup"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!canWrite}
            icon={<Upload className="size-4" />}
            onClick={() => {
              setRestoreError(null);
              setRestoreBackup(null);
              setRestoreFileName(null);
              setRestoreOpen(true);
            }}
          >
            Restore from backup…
          </Button>
        </Row>
        <Row gap={2} align="center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            icon={<Download className="size-4" />}
            onClick={() => {
              void handleExportSettings();
            }}
          >
            Export settings
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canWrite}
            icon={<Upload className="size-4" />}
            onClick={openImportDialog}
          >
            Import settings…
          </Button>
        </Row>

        {backupNotice ? (
          <Notice
            tone={backupNotice.tone === "success" ? "success" : "error"}
            layout="inline"
          >
            {backupNotice.text}
          </Notice>
        ) : null}

        <Overlay
          mode="dialog"
          open={restoreOpen}
          onOpenChange={(open) => {
            if (!open && !restoringBackup) {
              resetRestoreDialog();
            }
          }}
          title="Restore from backup"
          description="Your current data will be replaced with the contents of the backup file."
          body={
            <Stack gap={4}>
              <Row gap={2} align="center">
                <Input
                  ref={restoreInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  aria-label="Choose backup file"
                  onChange={(event) => {
                    void handleRestoreFileChosen(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={restoringBackup}
                  icon={<Upload className="size-4" />}
                  onClick={() => restoreInputRef.current?.click()}
                >
                  Choose backup file
                </Button>
                {restoreFileName ? (
                  <Text as="span" size="xs" tone="muted" truncate>
                    {restoreFileName}
                  </Text>
                ) : null}
              </Row>

              {restoreError ? (
                <Notice tone="error" layout="inline">
                  {restoreError}
                </Notice>
              ) : null}

              {restoreBackup ? (
                <Stack gap={3}>
                  <Stack
                    gap={2}
                    pad={3}
                    className="border-border-muted bg-raised rounded-lg border"
                  >
                    <Row justify="between" align="center" gap={3}>
                      <Text size="xs" tone="muted">
                        Exported
                      </Text>
                      <Text size="xs" weight="medium">
                        {new Date(restoreBackup.exportedAt).toLocaleString()}
                      </Text>
                    </Row>
                    <Row justify="between" align="center" gap={3}>
                      <Text size="xs" tone="muted">
                        Items
                      </Text>
                      <Text size="xs" weight="medium">
                        {restoreBackup.collections?.products?.length ?? 0}
                      </Text>
                    </Row>
                    <Row justify="between" align="center" gap={3}>
                      <Text size="xs" tone="muted">
                        Categories
                      </Text>
                      <Text size="xs" weight="medium">
                        {restoreBackup.collections?.categories?.length ?? 0}
                      </Text>
                    </Row>
                    <Row justify="between" align="center" gap={3}>
                      <Text size="xs" tone="muted">
                        Sales
                      </Text>
                      <Text size="xs" weight="medium">
                        {restoreBackup.collections?.sales?.length ?? 0}
                      </Text>
                    </Row>
                  </Stack>
                  <Notice tone="warning" layout="inline">
                    This replaces your current data. Sales made after this
                    backup will be lost.
                  </Notice>
                </Stack>
              ) : null}
            </Stack>
          }
          actions={
            <FormActions>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={restoringBackup}
                onClick={() => {
                  resetRestoreDialog();
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={!restoreBackup || restoringBackup}
                icon={
                  restoringBackup ? (
                    <Progress
                      kind="spinner"
                      size="sm"
                      label="Restoring backup"
                    />
                  ) : (
                    <RotateCcw className="size-4" />
                  )
                }
                onClick={() => {
                  void handleConfirmRestore();
                }}
              >
                {restoringBackup ? "Restoring…" : "Replace my data"}
              </Button>
            </FormActions>
          }
        />
      </Stack>
    </Stack>
  );
}
