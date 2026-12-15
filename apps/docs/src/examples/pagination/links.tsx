import { Pagination } from "@openinary/design/pagination";

export default function PaginationLinks() {
  return <Pagination page={3} pageSize={20} total={94} unit="members" href={(page) => `?page=${page}`} aria-label="Members" />;
}
