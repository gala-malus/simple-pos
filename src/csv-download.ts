export function triggerTextFileDownload(
  filename: string,
  content: string,
  mimeType: string
): boolean {
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
    return true;
  } catch {
    return false;
  }
}

export function triggerCsvDownload(filename: string, csvText: string): boolean {
  return triggerTextFileDownload(
    filename,
    `\uFEFF${csvText}`,
    "text/csv;charset=utf-8"
  );
}

export function triggerJsonDownload(
  filename: string,
  jsonText: string
): boolean {
  return triggerTextFileDownload(
    filename,
    jsonText,
    "application/json;charset=utf-8"
  );
}
