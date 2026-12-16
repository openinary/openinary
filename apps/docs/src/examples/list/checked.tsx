import { List, ListItem } from "@openinary/design/list";

export default function ListChecked() {
  return (
    <div className="text-oi-body">
      <List>
        <ListItem checked>Create the bucket "Marketing assets"</ListItem>
        <ListItem checked>Upload the first file</ListItem>
        <ListItem checked={false}>Replace the image URLs of the site</ListItem>
        <ListItem checked={false}>Connect your own domain</ListItem>
      </List>
    </div>
  );
}
