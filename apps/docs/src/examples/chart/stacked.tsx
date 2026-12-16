import { Chart, type ChartSeries } from "@openinary/design/chart";

const series: ChartSeries[] = [
  { key: "images", label: "Images" },
  { key: "videos", label: "Videos" },
  { key: "refused", label: "Refused", color: "danger" },
];

const data = Array.from({ length: 30 }, (_, i) => {
  const weekend = (i + 1) % 7 < 2 ? 0.45 : 1;
  return {
    date: `2026-11-${String(i + 1).padStart(2, "0")}`,
    values: {
      images: Math.round((9000 + ((i * 1370) % 4200)) * weekend),
      videos: Math.round((2100 + ((i * 910) % 1900)) * weekend),
      refused: i > 24 ? (i - 24) * 420 : 0,
    },
  };
});

export default function ChartStacked() {
  return (
    <div className="w-full rounded-oi-lg border border-oi-line bg-oi-card p-4">
      <h3 className="mb-3 text-oi-h3 text-oi-ink">Transformations</h3>
      <Chart label="Transformations per day" data={data} series={series} height={180} />
    </div>
  );
}
