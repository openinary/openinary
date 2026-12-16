import { Button } from "@openinary/design/button";
import { Card } from "@openinary/design/card";
import { Field } from "@openinary/design/field";
import { Input } from "@openinary/design/input";

export default function CardSetting() {
  return (
    <Card
      className="mx-auto max-w-lg"
      title="Custom domain"
      description="Serve your files from your own address."
      footer={
        <>
          <span className="flex-1">A DNS change can take an hour.</span>
          <Button variant="primary">Add domain</Button>
        </>
      }
    >
      <Field label="Domain">
        <Input placeholder="media.example.com" />
      </Field>
    </Card>
  );
}
