import { Button } from "@openinary/design/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@openinary/design/menu";
import { Table, TableBody, TableCell, TableColumn, TableHead, TableRow, TableSelectCell, TableSelectColumn, useTableSelection } from "@openinary/design/table";
import { Ellipsis, RefreshCw, Trash2 } from "lucide-react";

const keys = [
  { id: "k1", name: "Production site", key: "oi_live_8f2a…91cd", used: "2 minutes ago" },
  { id: "k2", name: "Staging", key: "oi_live_03be…7a10", used: "Yesterday" },
  { id: "k3", name: "Figma plugin", key: "oi_live_c41d…e5f2", used: "28 Nov" },
  { id: "k4", name: "Old blog", key: "oi_live_77a9…02bb", used: "Never" },
];

export default function TableSelection() {
  const selection = useTableSelection(keys.map((key) => key.id), ["k3"]);

  return (
    <Table
      label="API keys"
      minWidth={420}
      footer={
        <div className="flex w-full items-center justify-between">
          {selection.selected.size} of {keys.length} selected
          <Button size="small" variant="danger-secondary" disabled={!selection.selected.size} onClick={selection.clear}>
            Revoke
          </Button>
        </div>
      }
    >
      <TableHead>
        <TableSelectColumn {...selection.all} label="Select all keys" />
        <TableColumn>Name</TableColumn>
        <TableColumn width={160}>Key</TableColumn>
        <TableColumn width={130} secondary>
          Last used
        </TableColumn>
        <TableColumn width={52} align="end" hideLabel>
          Actions
        </TableColumn>
      </TableHead>
      <TableBody>
        {keys.map((key) => (
          <TableRow key={key.id} selected={selection.selected.has(key.id)}>
            <TableSelectCell {...selection.row(key.id)} label={`Select ${key.name}`} />
            <TableCell>{key.name}</TableCell>
            <TableCell>
              <code className="font-oi-mono text-oi-micro text-oi-ink-soft">{key.key}</code>
            </TableCell>
            <TableCell secondary>{key.used}</TableCell>
            <TableCell align="end">
              <Menu>
                <MenuTrigger render={<Button variant="ghost" size="small" icon={<Ellipsis />} aria-label={`Actions for ${key.name}`} />} />
                <MenuContent align="end">
                  <MenuItem icon={<RefreshCw />}>Rotate</MenuItem>
                  <MenuItem icon={<Trash2 />} danger>
                    Revoke
                  </MenuItem>
                </MenuContent>
              </Menu>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
