/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {PointerEvent, RefObject, useRef} from "react";
import {DRAG_DISTANCE_PX, SNAP_DISTANCE_PX} from "../../../hooks/useDraggablePosition";
import {windowSize} from "../../../utils/windowSize";

/** Which end of the box an edge moves along an axis: the left or top (-1), the right or bottom (1), or none. */
type Side = -1 | 0 | 1;

export type Edge = {x: Side; y: Side};

/** Where the box starts along an axis and how long it is there, in px; no length for its usual size. */
type Span = {start: number; length?: number};

/** Only the axes that were resized. */
export type Resized = {x?: Span; y?: Span};

type Resize = {edge: Edge; pointerX: number; pointerY: number; rect: DOMRect; resized?: Resized};

const AXES = {
    x: {startProperty: "--chat-box-left", lengthProperty: "--chat-box-chosen-width", start: "left", end: "right", length: "offsetWidth", ofWindow: "width"},
    y: {startProperty: "--chat-box-top", lengthProperty: "--chat-box-chosen-height", start: "top", end: "bottom", length: "offsetHeight", ofWindow: "height"},
} as const;

/** Moves the box's edge along an axis, as far as ChatBox.scss lets it; the opposite edge stays. Without `moved`, back to the usual size. */
const moveEdge = (box: HTMLElement, axis: keyof typeof AXES, {edge, rect}: Pick<Resize, "edge" | "rect">, moved?: number): Span | undefined => {
    const side = edge[axis];

    if (!side) return undefined;

    const {startProperty, lengthProperty, ...names} = AXES[axis];
    const start = Math.round(rect[names.start]);
    const end = Math.round(rect[names.end]);

    if (moved === undefined) {
        box.style.removeProperty(lengthProperty);
    } else {
        const room = side === 1 ? windowSize()[names.ofWindow] - start : end;
        const wanted = end - start + side * moved;

        box.style.setProperty(lengthProperty, `${room - wanted < SNAP_DISTANCE_PX ? room : wanted}px`);
    }

    const length = box[names.length];
    const newStart = side === 1 ? start : end - length;

    box.style.setProperty(startProperty, `${newStart}px`);

    return {start: newStart, length: moved === undefined ? undefined : length};
};

/** Resizes the box as its edges are dragged, straight in the DOM: `onResized` gets the outcome once they're let go. */
export const useBoxResize = (boxRef: RefObject<HTMLElement | null>, onResized: (resized: Resized) => void) => {
    const resizeRef = useRef<Resize | null>(null);

    return (edge: Edge) => ({
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
            if (event.button !== 0 || !boxRef.current) return;

            event.currentTarget.setPointerCapture(event.pointerId);
            resizeRef.current = {edge, pointerX: event.clientX, pointerY: event.clientY, rect: boxRef.current.getBoundingClientRect()};
        },
        onPointerMove: (event: PointerEvent<HTMLElement>) => {
            const resize = resizeRef.current;
            const box = boxRef.current;

            if (!resize || !box) return;

            const movedX = event.clientX - resize.pointerX;
            const movedY = event.clientY - resize.pointerY;

            if (!resize.resized && Math.hypot(movedX, movedY) < DRAG_DISTANCE_PX) return;

            resize.resized = {x: moveEdge(box, "x", resize, movedX), y: moveEdge(box, "y", resize, movedY)};
        },
        // Comes after the button is let go, and also when the browser takes the pointer away.
        onLostPointerCapture: () => {
            const resized = resizeRef.current?.resized;

            resizeRef.current = null;

            if (resized) onResized(resized);
        },
        onDoubleClick: () => {
            const box = boxRef.current;

            if (!box) return;

            const from = {edge, rect: box.getBoundingClientRect()};

            onResized({x: moveEdge(box, "x", from), y: moveEdge(box, "y", from)});
        },
    });
};
