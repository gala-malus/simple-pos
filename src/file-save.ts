// Unified file-save flow that never navigates away from the app:
//   1. File System Access save picker (desktop Chrome/Edge)
//   2. Web Share sheet with the file (iOS/iPadOS/Android — lets the user save to Files)
//   3. Anchor download (last-resort fallback)
export type SaveOutcome = "saved" | "shared" | "downloaded";

export class SaveCancelledError extends Error {
  constructor(message = "Save cancelled") {
    super(message);
    this.name = "AbortError";
  }
}

interface SaveFilePickerHandle {
  createWritable: () => Promise<{
    write: (data: unknown) => Promise<void>;
    close: () => Promise<void>;
  }>;
}

export async function saveTextFile(
  filename: string,
  content: string,
  mimeType: string
): Promise<SaveOutcome> {
  const picker = (
    window as unknown as {
      showSaveFilePicker?: (options: unknown) => Promise<SaveFilePickerHandle>;
    }
  ).showSaveFilePicker;

  if (typeof picker === "function") {
    try {
      const dot = filename.lastIndexOf(".");
      const ext = dot > 0 ? filename.slice(dot) : "";
      const handle = await picker({
        suggestedName: filename,
        types: [{ description: filename, accept: { [mimeType]: ext ? [ext] : [] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
      return "saved";
    } catch (error) {
      if ((error as { name?: string })?.name === "AbortError") {
        throw new SaveCancelledError();
      }
      // Unexpected picker failure: fall through to share/download.
    }
  }

  try {
    const file = new File([content], filename, { type: mimeType });
    const nav = navigator as Navigator & {
      share?: (data: { files?: File[]; title?: string }) => Promise<void>;
      canShare?: (data: { files?: File[] }) => boolean;
    };
    if (
      typeof nav.share === "function" &&
      (typeof nav.canShare !== "function" || nav.canShare({ files: [file] }))
    ) {
      await nav.share({ files: [file], title: filename });
      return "shared";
    }
  } catch (error) {
    if ((error as { name?: string })?.name === "AbortError") {
      throw new SaveCancelledError();
    }
  }

  const blob = new Blob([content], { type: mimeType });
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
