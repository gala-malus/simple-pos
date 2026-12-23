// Filename-safe brand slug derived from the shop's styling settings.
// Used to prepend the store name to exported files (CSV, backup, styling).

export function slugifyBrandName(name) {
  return String(name ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getBrandSlug() {
  try {
    const raw = globalThis?.localStorage?.getItem("pos-collection:styling");
    const records = raw ? JSON.parse(raw) : [];
    const record = Array.isArray(records)
      ? records.find((r) => r && r.id === "brand")
      : null;
    const slug = slugifyBrandName(record?.value?.brandName);
    return slug || "pos";
  } catch {
    return "pos";
  }
}
