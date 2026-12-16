import { Button } from "@openinary/design/button";
import { EmptyState } from "@openinary/design/empty-state";
import { SegmentedControl, SegmentedControlItem } from "@openinary/design/segmented-control";
import { Table, TableBody, TableCell, TableColumn, TableHead, TableSkeleton } from "@openinary/design/table";
import { useState } from "react";

const messages = {
  loading: undefined,
  empty: <EmptyState size="small" title="No buckets yet" description="A bucket holds your files and the URLs that serve them." actions={<Button size="small">Create bucket</Button>} />,
  error: <EmptyState size="small" title="The buckets could not be loaded" description="The server did not answer." actions={<Button size="small">Try again</Button>} />,
};

export default function TableStates() {
  const [state, setState] = useState<keyof typeof messages>("loading");

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <SegmentedControl aria-label="State" value={state} onValueChange={(value) => setState(value as keyof typeof messages)}>
        <SegmentedControlItem value="loading">Loading</SegmentedControlItem>
        <SegmentedControlItem value="empty">Empty</SegmentedControlItem>
        <SegmentedControlItem value="error">Error</SegmentedControlItem>
      </SegmentedControl>
      <Table label="Buckets" loading={state === "loading"} message={messages[state]}>
        <TableHead>
          <TableColumn>Bucket</TableColumn>
          <TableColumn width={90} align="end">
            Files
          </TableColumn>
          <TableColumn width={110} align="end">
            Size
          </TableColumn>
        </TableHead>
        <TableBody>
          {state === "loading" && (
            <TableSkeleton rows={3}>
              <TableCell />
              <TableCell align="end" />
              <TableCell align="end" />
            </TableSkeleton>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
