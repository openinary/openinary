import { Chart } from "@openinary/design/chart";

const spend = [0.42, 0.95, 1.61, 2.18, 2.4, 2.63, 3.5, 4.41, 5.02, 5.96, 6.31, 6.52, 7.74, 8.9, 9.65];
const data = spend.map((usd, i) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, values: { usd } }));

export default function ChartArea() {
  return (
    <div className="w-full rounded-oi-lg border border-oi-line bg-oi-card p-4">
      <h3 className="mb-3 text-oi-h3 text-oi-ink">Spend this period</h3>
      <Chart
        type="area"
        label="Spend since the start of the period"
        data={data}
        series={[{ key: "usd", label: "Spend" }]}
        format={{ style: "currency", currency: "USD" }}
      />
    </div>
  );
}
