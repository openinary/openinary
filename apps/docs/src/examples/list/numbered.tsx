import { List, ListItem } from "@openinary/design/list";

export default function ListNumbered() {
  return (
    <div className="max-w-[56ch] text-oi-body">
      <List numbered>
        <ListItem>A visitor opens the page.</ListItem>
        <ListItem>
          The CDN looks for the image:
          <List numbered>
            <ListItem>it has it, and answers</ListItem>
            <ListItem>it does not, and asks Openinary</ListItem>
          </List>
        </ListItem>
        <ListItem>The next visitor gets it from the CDN.</ListItem>
      </List>
    </div>
  );
}
