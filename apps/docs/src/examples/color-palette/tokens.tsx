import { ColorPalette, ColorTile } from "@openinary/design/color-palette";

export default function ColorPaletteTokens() {
  return (
    <ColorPalette aria-label="Surfaces">
      {["canvas", "page", "card", "sunken"].map((name) => (
        <ColorTile key={name} name={name} value={`--oi-${name}`} color={`var(--oi-${name})`} />
      ))}
    </ColorPalette>
  );
}
