import { Chart } from "@openinary/design/chart";

const deliveries = [4120, 4480, 3910, 2040, 1860, 4630, 5210, 5480, 5120, 4890, 2310, 2150, 5640, 6020];
const data = deliveries.map((requests, i) => ({ date: `2026-12-${String(i + 2).padStart(2, "0")}`, label: i === deliveries.length - 1 ? "Today" : undefined, values: { requests } }));

export default function ChartBars() {
  return (
    <div className="w-full rounded-oi-lg border border-oi-line bg-oi-card p-4">
      <h3 className="mb-3 text-oi-h3 text-oi-ink">Deliveries</h3>
      <Chart label="Deliveries per day" data={data} series={[{ key: "requests", label: "Deliveries" }]} />
    </div>
  );
}
