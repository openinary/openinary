import { Formula } from "@openinary/design/formula";

export default function FormulaInline() {
  return (
    <p className="max-w-[52ch] text-oi-body">
      An image of{" "}
      <Formula html="<math><mi>w</mi><mo>&times;</mo><mi>h</mi></math>" /> pixels keeps its shape when{" "}
      <Formula html="<math><mfrac><mi>w</mi><mi>h</mi></mfrac><mo>=</mo><mi>r</mi></math>" />, the ratio of the original.
    </p>
  );
}
