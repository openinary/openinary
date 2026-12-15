import { Chart } from "@openinary/design/chart";

const months = ["2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
const originals = [12, 14, 19, 22, 30, 31, 38, 47, 52, 58];
const renditions = [4, 6, 11, 18, 21, 29, 33, 35, 44, 61];

const data = months.map((date, i) => ({ date, values: { originals: originals[i], renditions: renditions[i] } }));

export default function ChartLines() {
  return (
    <div className="w-full rounded-oi-lg border border-oi-line bg-oi-card p-4">
      <h3 className="mb-3 text-oi-h3 text-oi-ink">Storage</h3>
      <Chart
        type="line"
        label="Storage per month"
        data={data}
        series={[
          { key: "originals", label: "Originals" },
          { key: "renditions", label: "Renditions" },
        ]}
        format={{ style: "unit", unit: "gigabyte" }}
      />
    </div>
  );
}
