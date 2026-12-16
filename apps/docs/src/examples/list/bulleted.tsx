import { List, ListItem } from "@openinary/design/list";

export default function ListBulleted() {
  return (
    <div className="max-w-[56ch] text-oi-body">
      <List>
        <ListItem>Images are resized, cropped and converted when a URL asks for it.</ListItem>
        <ListItem>
          Videos can also be:
          <List>
            <ListItem>trimmed, with a start and an end in seconds</ListItem>
            <ListItem>turned into a poster, at the second you choose</ListItem>
          </List>
        </ListItem>
        <ListItem>Every other file is stored and served as it is.</ListItem>
      </List>
    </div>
  );
}
