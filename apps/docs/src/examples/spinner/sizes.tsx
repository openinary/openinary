import { Spinner } from "@openinary/design/spinner";

export default function SpinnerSizes() {
  return (
    <div className="flex items-center gap-6">
      <Spinner size={12} label="Loading files" />
      <Spinner label="Loading members" />
      <span className="text-oi-ink-weak">
        <Spinner size={24} label="Loading the chart" />
      </span>
    </div>
  );
}
