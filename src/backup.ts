import type { BackupFile } from "@goodwork/app-sdk";
import type { ImportResult } from "@goodwork/app-sdk";
import { exportAllData, importAllData } from "@goodwork/app-sdk";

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

export async function exportBackupFile(): Promise<"saved" | "downloaded"> {
  const backup: BackupFile = await exportAllData();
  const json = JSON.stringify(backup, null, 2);
  const filename = `simple-pos-backup-${todayStamp()}.json`;
  const picker = (
    window as unknown as {
      showSaveFilePicker?: (options: unknown) => Promise<{
        createWritable: () => Promise<{
          write: (data: unknown) => Promise<void>;
          close: () => Promise<void>;
        }>;
      }>;
    }
  ).showSaveFilePicker;
  if (typeof picker === "function") {
    const handle = await picker({
      suggestedName: filename,
      types: [
        {
          description: "Simple POS backup",
          accept: { "application/json": [".json"] },
        },
      ],
    });
    const writable = await handle.createWritable();
    await writable.write(json);
    await writable.close();
    return "saved";
  }
  // Fallback: plain download (File System Access API unavailable).
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}

export async function readBackupFile(file: File): Promise<BackupFile> {
  const text = await file.text();
  const parsed = JSON.parse(text) as BackupFile;
  if (parsed?.app !== "simple-pos" || typeof parsed.collections !== "object") {
    throw new Error("Not a Simple POS backup file");
  }
  return parsed;
}

export function restoreFromBackup(backup: BackupFile): ImportResult {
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
