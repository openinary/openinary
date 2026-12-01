"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

const options = [
  { id: "system", label: "System theme", icon: Monitor },
  { id: "light", label: "Light theme", icon: Sun },
  { id: "dark", label: "Dark theme", icon: Moon },
] as const;

const noSubscribe = () => () => {};

/** Three small icon buttons in the footer: follow the system, light, dark. */
export function ThemeSwitch({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  // The stored theme is only known in the browser: no pick is shown on the server.
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  return (
    <div role="radiogroup" aria-label="Theme" className={cn("inline-flex gap-0.5 rounded-full p-0.5 shadow-[inset_0_0_0_0.5px_var(--line)]", className)}>
      {options.map(({ id, label, icon: Icon }) => {
        const on = mounted && theme === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            onClick={() => setTheme(id)}
            className={cn(
              "grid size-6 cursor-pointer place-items-center rounded-full text-ink-9 transition-colors duration-150 hover:text-ink-12",
              on && "bg-chip text-ink-12 shadow-[inset_0_0_0_0.5px_var(--line)]",
            )}
          >
            <Icon className="size-3.5" />
          </button>
        );
      })}
    </div>
  );
}
