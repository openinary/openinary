import { Pagination } from "@openinary/design/pagination";
import { useState } from "react";

export default function PaginationBasic() {
  const [page, setPage] = useState(1);
  return <Pagination page={page} pageSize={50} total={1240} unit="files" onPageChange={setPage} />;
}
