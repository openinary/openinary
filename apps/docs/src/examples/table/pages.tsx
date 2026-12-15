import { Badge } from "@openinary/design/badge";
import { Pagination } from "@openinary/design/pagination";
import { Table, TableBody, TableCell, TableColumn, TableHead, TableRow } from "@openinary/design/table";
import { useState } from "react";

const events = ["File uploaded", "Bucket created", "API key revoked", "Member invited", "File deleted"];
const log = Array.from({ length: 48 }, (_, i) => ({ id: 1048 - i, event: events[i % 5], ok: i % 7 !== 3, at: `${String(23 - (i % 24)).padStart(2, "0")}:14` }));

export default function TablePages() {
  const [page, setPage] = useState(1);

  return (
    <Table
      label="Activity"
      maxHeight={260}
      footer={<Pagination page={page} total={log.length} pageSize={12} unit="events" onPageChange={setPage} />}
    >
      <TableHead>
        <TableColumn>Event</TableColumn>
        <TableColumn width={110}>Result</TableColumn>
        <TableColumn width={90} align="end">
          Time
        </TableColumn>
      </TableHead>
      <TableBody>
        {log.slice((page - 1) * 12, page * 12).map((row) => (
          <TableRow key={row.id}>
            <TableCell>{row.event}</TableCell>
            <TableCell>
              <Badge tone={row.ok ? "success" : "danger"}>{row.ok ? "Done" : "Refused"}</Badge>
            </TableCell>
            <TableCell align="end">{row.at}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
