import { DocsTable } from "@openinary/design/docs-table";

const parameters = ["Width", "Height", "Crop", "Quality", "Format", "Trim", "Rotate"];
const support: Record<string, boolean[]> = {
  Images: [true, true, true, true, true, false, true],
  Videos: [true, true, true, true, true, true, false],
  GIFs: [true, true, true, true, true, false, false],
};

export default function DocsTablePinned() {
  return (
    <DocsTable caption="What each kind of file supports" pinned className="mx-auto max-w-[520px]">
      <thead>
        <tr>
          <th scope="col">Kind</th>
          {parameters.map((p) => <th key={p} scope="col">{p}</th>)}
        </tr>
      </thead>
      <tbody>
        {Object.entries(support).map(([kind, values]) => (
          <tr key={kind}>
            <th scope="row">{kind}</th>
            {values.map((yes, i) => <td key={parameters[i]}>{yes ? "Yes" : "No"}</td>)}
          </tr>
        ))}
      </tbody>
    </DocsTable>
  );
}
