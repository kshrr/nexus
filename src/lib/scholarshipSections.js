const normalise = (text) =>
  String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * The crawler's sections in the page's own order, without text the page already
 * shows elsewhere (the description the overview card prints, repeated lines).
 * Sections left with nothing are dropped.
 */
export function prepareSections(sections, description) {
  const known = normalise(description);
  const out = [];
  for (const section of sections ?? []) {
    const seen = new Set();
    const items = section.items.filter((item) => {
      const key = normalise(item);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      // The same paragraph as the description, or a slice of it.
      return !(known && key.length > 20 && known.includes(key));
    });
    if (items.length) out.push({ ...section, items });
  }
  return out;
}
