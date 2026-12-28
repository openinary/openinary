import type { Sharp } from "sharp";
import { parseBackgroundColor } from "./background";

export const applyRotation = (
  image: Sharp,
  rotateParam: number,
  background?: string,
): Sharp => {
  const backgroundColor = parseBackgroundColor(background);

  return image.rotate(rotateParam, { background: backgroundColor });
};
