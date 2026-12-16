import { Button } from "@openinary/design/button";
import { Card } from "@openinary/design/card";
import { EmptyState } from "@openinary/design/empty-state";
import { ImageUp, Upload } from "lucide-react";

export default function EmptyStateBasic() {
  return (
    <Card>
      <EmptyState
        icon={<ImageUp />}
        title="No files in this bucket"
        description="Drop images or videos here, or send them with the API. They get a public URL right away."
        actions={
          <>
            <Button variant="primary" icon={<Upload />}>
              Upload files
            </Button>
            <Button>Create an API key</Button>
          </>
        }
      />
    </Card>
  );
}
