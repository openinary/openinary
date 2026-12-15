import { Avatar } from "@openinary/design/avatar";
import { Badge } from "@openinary/design/badge";
import { Button } from "@openinary/design/button";
import { Card } from "@openinary/design/card";
import { Skeleton } from "@openinary/design/skeleton";
import { useState } from "react";

// Drawn and measured while it loads, never shown.
const SAMPLE = { name: "Sample name", email: "sample@example.com", role: "Member" };
const USER = { name: "Alex Martin", email: "alex@example.com", role: "Owner" };

export default function SkeletonLoading() {
  const [user, setUser] = useState<typeof USER>();
  const shown = user ?? SAMPLE;
  return (
    <div className="mx-auto flex max-w-sm flex-col items-start gap-3">
      <Button onClick={() => setUser(user ? undefined : USER)}>{user ? "Load again" : "Show the profile"}</Button>
      <Skeleton loading={!user} label="Loading the profile" className="w-full">
        <Card>
          <div className="flex items-center gap-3">
            <Avatar name={shown.name} size={32} decorative />
            <div className="min-w-0 flex-1">
              <div className="truncate text-oi-label text-oi-ink">{shown.name}</div>
              <div className="truncate text-oi-meta text-oi-ink-weak">{shown.email}</div>
            </div>
            <Badge>{shown.role}</Badge>
          </div>
        </Card>
      </Skeleton>
    </div>
  );
}
