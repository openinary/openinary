"use client";

import { useState } from "react";
import { BookOpen, CircleDot, MessageSquare, X } from "lucide-react";
import { Button, Separator } from "@openinary/ui";
import { DOCS_SITE_URL } from "@openinary/site";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface HelpMenuItemProps {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  rightContent?: React.ReactNode;
}

function HelpMenuItem({ icon, label, onClick, rightContent }: HelpMenuItemProps) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-2 px-1.5 py-1 rounded-md hover:bg-accent transition-colors text-left"
    >
      <div className="flex-shrink-0 text-muted-foreground">
        {icon}
      </div>
      <span className="flex-1 text-sm">{label}</span>
      {rightContent && <div className="flex-shrink-0">{rightContent}</div>}
    </button>
  );
}

export function ChatbotButton() {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="icon"
          className="fixed bottom-6 right-6 h-10 w-10 rounded-full shadow-lg z-50 cursor-pointer bg-white dark:bg-black text-black dark:text-white hover:bg-gray-100 dark:hover:bg-gray-900 border border-primary/20 hover:border-primary/30"
          aria-label={open ? "Close help chatbot" : "Open help chatbot"}
        >
          <div className="relative h-5 w-5">
            <span
              className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-lg font-medium transition-all duration-200 ${
                open ? "opacity-0 rotate-90 scale-0" : "opacity-100 rotate-0 scale-100"
              }`}
            >
              ?
            </span>
            <X
              className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-5 w-5 transition-all duration-200 ${
                open ? "opacity-100 rotate-0 scale-100" : "opacity-0 -rotate-90 scale-0"
              }`}
            />
          </div>
        </Button>
      </PopoverTrigger>
      <PopoverContent 
        side="top" 
        align="end"
        sideOffset={16}
        className="w-64 p-0"
      >
        <div className="p-2 space-y-2">
          <div className="space-y-0.5">
            <HelpMenuItem
              icon={<BookOpen className="h-3.5 w-3.5" />}
              label="Documentation"
              onClick={() => {
                window.open(DOCS_SITE_URL, '_blank');
                setOpen(false);
              }}
            />
          </div>

          <Separator />

          <div className="space-y-0.5">
            <HelpMenuItem
              icon={<CircleDot className="h-3.5 w-3.5" />}
              label="Open an Issue"
              onClick={() => {
                window.open('https://github.com/openinary/openinary/issues/new', '_blank');
                setOpen(false);
              }}
            />
            <HelpMenuItem
              icon={<MessageSquare className="h-3.5 w-3.5" />}
              label="Discussions"
              onClick={() => {
                window.open('https://github.com/openinary/openinary/discussions', '_blank');
                setOpen(false);
              }}
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
