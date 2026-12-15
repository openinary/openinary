import { Avatar, AvatarGroup } from "@openinary/design/avatar";

const members = ["Alex", "Billie", "Charlie", "Dana", "Eli", "Frankie", "Gray"];

export default function AvatarGroupExample() {
  return (
    <AvatarGroup aria-label="Members of Marketing" max={4} size={32}>
      {members.map((name) => (
        <Avatar key={name} name={name} fallback="initials" />
      ))}
    </AvatarGroup>
  );
}
