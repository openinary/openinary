"use client";

import { ContextMenu as Base } from "@base-ui/react/context-menu";
import { MenuContent } from "./menu";

/** Holds the open state. Renders nothing. */
export const ContextMenu: typeof Base.Root = Base.Root;

/** The area that answers a right click, or a long press on a touch screen. A `<div>`: pass `render` to make it the card or the row itself. */
export const ContextMenuTrigger: typeof Base.Trigger = Base.Trigger;

/** The popup, at the pointer. Fill it with the rows of Menu: `MenuItem`, `MenuGroup`, `MenuSub`. A bottom sheet at 640px and under. */
export const ContextMenuContent: typeof MenuContent = MenuContent;
