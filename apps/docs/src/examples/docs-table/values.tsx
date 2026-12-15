import { DocsTable, DocsTableValue } from "@openinary/design/docs-table";

const hosts = [
  ["Delivery", "https://cdn.openinary.dev/b/k3x9/t/", "In your pages"],
  ["Upload", "https://cdn.openinary.dev/upload", "With an API key"],
  ["MCP", "https://cdn.openinary.dev/mcp", "By an agent"],
] as const;

export default function DocsTableValues() {
  return (
    <DocsTable caption="Addresses of the API" hideCaption>
      <thead>
        <tr>
          <th scope="col">Service</th>
          <th scope="col">Address</th>
          <th scope="col">Used</th>
        </tr>
      </thead>
      <tbody>
        {hosts.map(([name, url, use]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td><DocsTableValue value={url} label={`Copy the ${name} address`} /></td>
            <td>{use}</td>
          </tr>
        ))}
      </tbody>
    </DocsTable>
  );
}
