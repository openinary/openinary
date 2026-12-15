import { Formula } from "@openinary/design/formula";

const bitrate = `<math display="block">
  <mi>size</mi><mo>=</mo>
  <mfrac>
    <mrow><mo>(</mo><msub><mi>b</mi><mtext>video</mtext></msub><mo>+</mo><msub><mi>b</mi><mtext>audio</mtext></msub><mo>)</mo><mo>&times;</mo><mi>t</mi></mrow>
    <mn>8</mn>
  </mfrac>
</math>`;

export default function FormulaBlock() {
  return <Formula block html={bitrate} label="Size equals the video bitrate plus the audio bitrate, times the duration, over eight" />;
}
