import { Badge } from "@openinary/design/badge";
import { DocsTable } from "@openinary/design/docs-table";

const rows = [
  ["JPEG", "image/jpeg", true, "100 MB"],
  ["WebP", "image/webp", true, "100 MB"],
  ["PSD", "image/vnd.adobe.photoshop", false, "100 MB"],
  ["MP4", "video/mp4", true, "2 GB"],
] as const;

export default function DocsTableLimits() {
  return (
    <DocsTable caption="Formats you can upload">
      <thead>
        <tr>
          <th scope="col">Format</th>
          <th scope="col">Type</th>
          <th scope="col">Transformed</th>
          <th scope="col" data-align="end">Largest file</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([format, type, transformed, size]) => (
          <tr key={format}>
            <th scope="row">{format}</th>
            <td><code>{type}</code></td>
            <td><Badge size="small" tone={transformed ? "success" : "neutral"}>{transformed ? "Yes" : "Stored only"}</Badge></td>
            <td data-align="end">{size}</td>
          </tr>
        ))}
      </tbody>
    </DocsTable>
  );
}
