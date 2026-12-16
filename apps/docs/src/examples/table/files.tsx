import { Table, TableBody, TableCell, TableColumn, TableHead, TableRow, TableRowLink } from "@openinary/design/table";
import { Thumbnail } from "@openinary/design/thumbnail";
import { useState } from "react";

const files = [
  { name: "handbag.webp", kind: "image" as const, src: "/docs/images/design/handbag.webp", kb: 111, updated: "14 Dec 2026" },
  { name: "waves.mp4", kind: "video" as const, src: "/docs/images/design/clip.jpg", kb: 39_100, updated: "12 Dec 2026" },
  { name: "vase.webp", kind: "image" as const, src: "/docs/images/design/vase.webp", kb: 17, updated: "9 Dec 2026" },
  { name: "brand-guidelines-2026-final-approved-by-legal.pdf", kind: "file" as const, kb: 2_150, updated: "30 Nov 2026" },
];

export default function TableFiles() {
  const [sort, setSort] = useState<"ascending" | "descending">("descending");
  const rows = files.toSorted((a, b) => (sort === "ascending" ? a.kb - b.kb : b.kb - a.kb));

  return (
    <Table label="Files in Marketing assets">
      <TableHead>
        <TableColumn>Name</TableColumn>
        <TableColumn width={110} secondary>
          Type
        </TableColumn>
        <TableColumn width={110} align="end" sort={sort} onSort={setSort}>
          Size
        </TableColumn>
        <TableColumn width={130} align="end" secondary>
          Updated
        </TableColumn>
      </TableHead>
      <TableBody>
        {rows.map((file) => (
          <TableRow key={file.name}>
            <TableCell>
              <div className="flex items-center gap-2.5">
                <Thumbnail src={file.src} kind={file.kind} />
                <TableRowLink href={`#${file.name}`}>{file.name}</TableRowLink>
              </div>
            </TableCell>
            <TableCell secondary>{file.kind}</TableCell>
            <TableCell align="end">{file.kb.toLocaleString("en-US")} KB</TableCell>
            <TableCell align="end" secondary>
              {file.updated}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
