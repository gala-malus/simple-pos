import type { BackupFile } from "@goodwork/app-sdk";
import type { ImportResult } from "@goodwork/app-sdk";
import { exportAllData, importAllData } from "@goodwork/app-sdk";
import { getBrandSlug } from "./brand.js";
import { saveTextFile } from "./file-save";
import { BRAND_LOGO_SRC } from "./logo-data";
import { normalizeCustomCurrency } from "./pos-core.js";
import { isValidLogoDataUrl, normalizeStyling } from "./styling-core.js";
import type { CustomCurrency } from "./pos-core.js";
import type { StylingSettings } from "./styling-core.js";

export const LAST_BACKUP_KEY = "simple-pos-last-backup-at";
export const BACKUP_STALE_DAYS = 7;

export function getLastBackupAt(): string | null {
  try {
    return window.localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

export function markBackedUp(at: Date = new Date()): void {
  try {
    window.localStorage.setItem(LAST_BACKUP_KEY, at.toISOString());
  } catch {
    /* ignore */
  }
}

export function isBackupStale(lastBackupAt: string | null): boolean {
  if (!lastBackupAt) return true;
  const parsed = Date.parse(lastBackupAt);
  if (Number.isNaN(parsed)) return true;
  return Date.now() - parsed > BACKUP_STALE_DAYS * 24 * 60 * 60 * 1000;
}

function todayStamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export async function exportBackupFile(): Promise<{ outcome: "saved" | "shared" | "downloaded"; filename: string }> {
  const backup: BackupFile = await exportAllData();
  const json = JSON.stringify(backup, null, 2);
  const filename = `${getBrandSlug()}-backup-${todayStamp()}.json`;
  const outcome = await saveTextFile(filename, json, "application/json");
  return { outcome, filename };
}

export async function readBackupFile(file: File): Promise<BackupFile> {
  const text = await file.text();
  const parsed = JSON.parse(text) as BackupFile;
  if (parsed?.app !== "simple-pos" || typeof parsed.collections !== "object") {
    throw new Error("Not a Simple POS backup file");
  }
  return parsed;
}

export async function restoreFromBackup(backup: BackupFile): Promise<ImportResult> {
  return importAllData(backup);
}

export function backupCounts(backup: BackupFile): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const [name, records] of Object.entries(backup.collections ?? {})) {
    counts[name] = Array.isArray(records) ? records.length : 0;
  }
  return counts;
}

export async function currentDataCounts(): Promise<Record<string, number>> {
  const all = await exportAllData();
  return backupCounts(all);
}

export async function exportSettingsFile(): Promise<{
  outcome: "saved" | "shared" | "downloaded";
  filename: string;
}> {
  const all = await exportAllData(["settings", "styling"]);
  const stylingRecords = Array.isArray(all.collections?.styling)
    ? all.collections.styling
    : [];
  const brandEntry =
    stylingRecords.find((record) => record?.id === "brand") ??
    stylingRecords[0];
  const normalized = normalizeStyling(brandEntry?.value);
  const embeddedDefaultLogo =
    normalized.logoMode === "default" && isValidLogoDataUrl(BRAND_LOGO_SRC)
      ? BRAND_LOGO_SRC.trim()
      : "";
  const exportedStyling = {
    ...normalized,
    logoDataUrl:
      embeddedDefaultLogo !== ""
        ? embeddedDefaultLogo
        : normalized.logoMode === "custom"
          ? normalized.logoDataUrl
          : "",
    logoMode: embeddedDefaultLogo !== "" ? "custom" : normalized.logoMode,
  };

  const payload: BackupFile = {
    ...all,
    kind: "settings",
    collections: {
      settings: Array.isArray(all.collections?.settings)
        ? all.collections.settings
        : [],
      styling: [
        {
          id: "brand",
          value: exportedStyling,
        },
      ],
    },
  };
  const json = JSON.stringify(payload, null, 2);
  const filename = `${getBrandSlug()}-settings-${todayStamp()}.json`;
  const outcome = await saveTextFile(filename, json, "application/json");
  return { outcome, filename };
}

export async function readSettingsFile(file: File): Promise<BackupFile> {
  const backup = await readBackupFile(file);
  const collections: BackupFile["collections"] = {};
  if (Array.isArray(backup.collections?.settings)) {
    collections.settings = backup.collections.settings;
  }
  if (Array.isArray(backup.collections?.styling)) {
    collections.styling = backup.collections.styling;
  }
  if (Object.keys(collections).length === 0) {
    throw new Error(
      "That file has no settings in it. Use a full backup file with Restore instead."
    );
  }
  return {
    ...backup,
    collections,
  };
}

export function settingsSummary(backup: BackupFile): {
  currency: string | null;
  customCurrency: CustomCurrency | null;
  fpsEnabled: boolean | null;
  brandName: string | null;
  styling: StylingSettings | null;
} {
  const settingsRecords = backup.collections?.settings ?? [];
  const paymentEntry =
    settingsRecords.find((r) => r?.id === "payment") ?? settingsRecords[0];
  const value = (paymentEntry?.value ?? {}) as {
    currency?: unknown;
    customCurrency?: unknown;
    fpsEnabled?: unknown;
  };
  const stylingRecords = backup.collections?.styling ?? [];
  const brandEntry =
    stylingRecords.find((r) => r?.id === "brand") ?? stylingRecords[0];
  const brand = (brandEntry?.value ?? {}) as { brandName?: unknown };
  return {
    currency: typeof value.currency === "string" ? value.currency : null,
    customCurrency: normalizeCustomCurrency(value.customCurrency),
    fpsEnabled: typeof value.fpsEnabled === "boolean" ? value.fpsEnabled : null,
    brandName: typeof brand.brandName === "string" ? brand.brandName : null,
    styling:
      stylingRecords.length > 0 ? normalizeStyling(brandEntry?.value) : null,
  };
}
