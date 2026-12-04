"use client";

/**
 * Drag assets onto a folder (a row, a tile or a crumb) to move them there, with
 * Pragmatic drag and drop (native HTML5 drag, so dropping files from the desktop
 * keeps going to the upload dropzone). Dragging a selected item moves the whole
 * selection; any other item moves alone.
 *
 * Refs are callback refs cached per path, so a re-render mid-drag (the hovered
 * folder changing) never tears down the element being dragged. They read the
 * latest selection and move handler through a ref.
 */
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import { draggable, dropTargetForElements } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { pointerOutsideOfPreview } from "@atlaskit/pragmatic-drag-and-drop/element/pointer-outside-of-preview";
import { setCustomNativeDragPreview } from "@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview";
import { useRef, useState } from "react";

import { type Entry, describe, parentOf } from "./actions";

const KIND = "openinary-assets";
type Payload = { kind: typeof KIND; entries: Entry[] };
const isPayload = (d: Record<string | symbol, unknown>): d is Payload => d.kind === KIND;

/** A folder can take what's dragged unless it's one of them, inside one of them, or already their folder. */
function accepts(dest: string, entries: Entry[]) {
  return entries.every((e) => e.path !== dest && !dest.startsWith(`${e.path}/`) && parentOf(e.path) !== dest);
}

export function useAssetDnd(opts: {
  enabled: boolean;
  /** What a drag that starts on this item carries. */
  dragged: (e: Entry) => Entry[];
  onMove: (entries: Entry[], destination: string) => void;
}) {
  const latest = useRef(opts);
  latest.current = opts;
  const [over, setOver] = useState<string | null>(null);
  const [moving, setMoving] = useState<Set<string> | null>(null);
  const cache = useRef(new Map<string, (el: HTMLElement | null) => (() => void) | undefined>());

  const target = (el: HTMLElement, dest: string) =>
    dropTargetForElements({
      element: el,
      canDrop: ({ source }) => latest.current.enabled && isPayload(source.data) && accepts(dest, source.data.entries),
      getData: () => ({ dest }),
      onDragEnter: () => setOver(dest),
      onDragLeave: () => setOver((o) => (o === dest ? null : o)),
      onDrop: ({ source }) => {
        setOver(null);
        if (isPayload(source.data)) latest.current.onMove(source.data.entries, dest);
      },
    });

  /** On a row or tile: drags the item (or the selection), and takes drops when it's a folder. */
  const item = (e: Entry) => {
    const key = `${e.kind}:${e.path}`;
    let ref = cache.current.get(key);
    if (!ref) {
      ref = (el) => {
        if (!el) return;
        const drag = draggable({
          element: el,
          canDrag: () => latest.current.enabled,
          getInitialData: () => ({ kind: KIND, entries: latest.current.dragged(e) }) satisfies Payload,
          onGenerateDragPreview: ({ nativeSetDragImage, source }) => {
            const entries = isPayload(source.data) ? source.data.entries : [e];
            setCustomNativeDragPreview({
              nativeSetDragImage,
              getOffset: pointerOutsideOfPreview({ x: "14px", y: "6px" }),
              render: ({ container }) => {
                const chip = document.createElement("div");
                chip.className = "as-dragchip";
                chip.textContent = entries.length === 1 ? entries[0].name : describe(entries);
                container.append(chip);
              },
            });
          },
          onDragStart: ({ source }) => isPayload(source.data) && setMoving(new Set(source.data.entries.map((x) => x.path))),
          onDrop: () => setMoving(null),
        });
        return e.kind === "folder" ? combine(drag, target(el, e.path)) : drag;
      };
      cache.current.set(key, ref);
    }
    return ref;
  };

  /** On a crumb: takes drops for that folder ("" for All assets). */
  const folder = (dest: string) => {
    const key = `crumb:${dest}`;
    let ref = cache.current.get(key);
    if (!ref) {
      ref = (el) => (el ? target(el, dest) : undefined);
      cache.current.set(key, ref);
    }
    return ref;
  };

  return { item, folder, over, moving };
}
