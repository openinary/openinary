import { Button } from "@openinary/design/button";
import { Chart } from "@openinary/design/chart";
import { useState } from "react";

const days = [320, 410, 380, 520, 610, 480, 702];
const data = days.map((requests, i) => ({ date: `2026-12-${String(i + 9).padStart(2, "0")}`, values: { requests } }));
const series = [{ key: "requests", label: "Deliveries" }];

export default function ChartStates() {
  const [loading, setLoading] = useState(false);

  return (
    <div className="grid w-full gap-4 sm:grid-cols-3">
      <div className="min-w-0 rounded-oi-lg border border-oi-line bg-oi-card p-4">
        <Chart label="Deliveries, loading" data={[]} series={series} height={100} loading />
      </div>
      <div className="min-w-0 rounded-oi-lg border border-oi-line bg-oi-card p-4">
        <Chart label="Deliveries, none" data={data.map((day) => ({ ...day, values: {} }))} series={series} height={100} empty="No delivery in this period" />
      </div>
      <div className="min-w-0 rounded-oi-lg border border-oi-line bg-oi-card p-4">
        <Chart label="Deliveries, updating" data={data} series={series} height={100} loading={loading} />
      </div>
      <Button className="justify-self-center sm:col-span-3" size="small" onClick={() => setLoading(!loading)}>
        {loading ? "Stop loading" : "Load again"}
      </Button>
    </div>
  );
}
