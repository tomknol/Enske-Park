type ProjectedLabel = { x: number; y: number; width: number; height: number };

/** Leave each price over its own pin. Split close pairs vertically until both can be tapped. */
export function priceLabelOffsets(labels: readonly ProjectedLabel[]): number[] {
  const [a, b] = labels;
  const gap = 10;
  if (!b || Math.abs(a.x - b.x) >= (a.width + b.width) / 2 + gap) {
    return labels.map(() => 0);
  }
  const distance = (a.height + b.height) / 2 + gap;
  const shift = Math.max(0, (distance - Math.abs(a.y - b.y)) / 2);
  if (!shift) return [0, 0];
  return a.y <= b.y ? [-shift, shift] : [shift, -shift];
}

/** Leave room for the label, its focus ring and surrounding streets, even on a short screen. */
export function priceFitPadding(
  width: number,
  height: number,
  insets: { top: number; bottom: number; left?: number },
  labelWidth: number,
) {
  // MapLibre requires a positive viewport, including while the panels are resizing.
  const rail = Math.min(insets.left ?? 0, width * 0.75);
  const side = Math.min(labelWidth / 2 + 20, (width - rail) * 0.45);
  if (rail) {
    // In landscape both panels sit on the left. Keep the lower controls clear.
    return { left: rail + side, right: side, top: height * 0.17, bottom: height * 0.36 };
  }
  const controls = width <= 580 ? (height <= 640 ? 64 : 32) : 0;
  const scale = Math.min(1, (height * 0.9) / Math.max(1, insets.top + insets.bottom + controls));
  const top = insets.top * scale;
  const bottom = (insets.bottom + controls) * scale;
  const margin = Math.min(96, (height - top - bottom) * 0.3);
  return { left: side, right: side, top: top + margin, bottom: bottom + margin };
}
