import { ColorPalette, ColorTile } from "@openinary/design/color-palette";

export default function ColorPaletteBrand() {
  return (
    <ColorPalette aria-label="Brand colors of the spring campaign">
      <ColorTile name="Ocean" value="#2257c7" />
      <ColorTile name="Moss" value="#137a39" />
      <ColorTile name="Clay" value="#d97706" />
      <ColorTile name="Paper" value="#ffffff" />
      <ColorTile name="Veil" value="#18181647" />
    </ColorPalette>
  );
}
