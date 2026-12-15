import { Avatar } from "@openinary/design/avatar";

const photo =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Crect width='80' height='80' fill='%23fbbf24'/%3E%3Ccircle cx='40' cy='48' r='22' fill='%23fff7ed'/%3E%3Cpath d='M0 62c22-14 58-14 80 0v18H0z' fill='%23ea580c'/%3E%3C/svg%3E";

export default function AvatarFallbacks() {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar name="Alex" src={photo} size={40} />
      <Avatar name="Alex" size={40} />
      <Avatar name="Design team" fallback="initials" size={40} />
      <Avatar name="Acme" kind="workspace" src={photo} size={40} />
      <Avatar name="Acme" kind="workspace" size={40} />
      <Avatar name="Marketing assets" kind="workspace" fallback="initials" size={40} />
    </div>
  );
}
