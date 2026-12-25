/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useRef} from 'react';
import {usePersistentState} from "./usePersistentState";
import {windowSize} from "../utils/windowSize";

type DraggableOptions = {
    tabId: number;
    chatBoxId: string;
}

type Position = {
    left: string;
    top: string;
}

type DragState = {
    offsetX: number;
    offsetY: number;
    startX: number;
    startY: number;
    isDown: boolean;
    isDragging: boolean;
}

// Less is a click whose mouse slipped, which mustn't take the box from its place.
export const DRAG_DISTANCE_PX = 4;

/** This near the window's edge, the box sticks to it. */
export const SNAP_DISTANCE_PX = 20;

// Versions up to 1.10.0 could save "NaNpx".
const usable = (saved: string, opening: string) => (saved.includes("NaN") ? opening : saved);

type HandleDrag = (boxRef: React.RefObject<HTMLDivElement | null>, SNAP_DISTANCE?: number) => () => void;

export function useDraggablePosition (
    {tabId, chatBoxId}: DraggableOptions,
    initialPosition: Position = {left: "100px", top: "100px"}
): [Position, HandleDrag, React.Dispatch<React.SetStateAction<Position>>] {
    const [saved, setPosition] = usePersistentState<Position>("chatBoxPosition", initialPosition, {tabId, chatBoxId});
    const posRef = useRef<DragState>({offsetX: 0, offsetY: 0, startX: 0, startY: 0, isDown: false, isDragging: false});
    const position = {left: usable(saved.left, initialPosition.left), top: usable(saved.top, initialPosition.top)};

    const handleDrag = (boxRef: React.RefObject<HTMLDivElement | null>, SNAP_DISTANCE: number = SNAP_DISTANCE_PX) => {
        const box = boxRef.current;

        if (!box) return () => { };

        const header = box.querySelector(".chat-box-header");

        if (!header) return () => { };

        const handleMouseDown = (e: MouseEvent) => {
            const rect = box.getBoundingClientRect();

            posRef.current = {
                offsetX: rect.left - e.clientX,
                offsetY: rect.top - e.clientY,
                startX: e.clientX,
                startY: e.clientY,
                isDown: true,
                isDragging: false,
            };
        };

        const handleMouseMove = (e: MouseEvent) => {
            const drag = posRef.current;

            if (!drag.isDown) return;

            drag.isDragging ||= Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) >= DRAG_DISTANCE_PX;

            if (!drag.isDragging) return;

            let newLeft = e.clientX + drag.offsetX;
            let newTop = e.clientY + drag.offsetY;

            const {width: viewportWidth, height: viewportHeight} = windowSize();
            const {offsetWidth: boxWidth, offsetHeight: boxHeight} = box;

            // Apply bounds and snapping
            newLeft = Math.max(0, Math.min(newLeft, viewportWidth - boxWidth));
            newTop = Math.max(0, Math.min(newTop, viewportHeight - boxHeight));

            if (newLeft < SNAP_DISTANCE) {
                newLeft = 0;
            } else if (viewportWidth - boxWidth - newLeft < SNAP_DISTANCE) {
                newLeft = viewportWidth - boxWidth;
            }

            if (newTop < SNAP_DISTANCE) {
                newTop = 0;
            } else if (viewportHeight - boxHeight - newTop < SNAP_DISTANCE) {
                newTop = viewportHeight - boxHeight;
            }

            box.style.setProperty("--chat-box-left", `${newLeft}px`);
            box.style.setProperty("--chat-box-top", `${newTop}px`);

            e.preventDefault();
        };

        const handleMouseUp = () => {
            if (posRef.current.isDown) {
                posRef.current.isDown = false;
                setPosition({
                    left: box.style.getPropertyValue("--chat-box-left"),
                    top: box.style.getPropertyValue("--chat-box-top")
                });
            }
        };

        header.addEventListener("mousedown", handleMouseDown as EventListener);
        document.addEventListener("mousemove", handleMouseMove as EventListener);
        document.addEventListener("mouseup", handleMouseUp as EventListener);

        return () => {
            header.removeEventListener("mousedown", handleMouseDown as EventListener);
            document.removeEventListener("mousemove", handleMouseMove as EventListener);
            document.removeEventListener("mouseup", handleMouseUp as EventListener);
        };
    };

    return [position, handleDrag, setPosition];
}