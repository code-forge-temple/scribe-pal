/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

const SCROLLS = /auto|scroll/;

// A textarea scrolls whatever its overflow says: the shadow DOM's `all: unset` leaves it `visible`.
const scrollsOnAxis = (element: HTMLElement, overflow: string) => element.tagName === "TEXTAREA" || SCROLLS.test(overflow);

const hasRoom = (delta: number, scrolled: number, size: number, contentSize: number) => (delta > 0 ? scrolled + size < contentSize - 1 : delta < 0 && scrolled > 0);

const canScroll = (element: HTMLElement, deltaX: number, deltaY: number): boolean => {
    const style = getComputedStyle(element);

    return (scrollsOnAxis(element, style.overflowY) && hasRoom(deltaY, element.scrollTop, element.clientHeight, element.scrollHeight))
        || (scrollsOnAxis(element, style.overflowX) && hasRoom(deltaX, element.scrollLeft, element.clientWidth, element.scrollWidth));
};

/** What a turn of the wheel scrolls: the innermost element under the pointer that can still go its way. Looked for inside `root` only, if given. */
export const wheelTarget = (event: WheelEvent, root?: HTMLElement): HTMLElement | undefined => {
    // Shift turns the wheel sideways.
    const [deltaX, deltaY] = event.shiftKey && event.deltaX === 0 ? [event.deltaY, 0] : [event.deltaX, event.deltaY];

    for (const node of event.composedPath()) {
        if (node === root) return undefined;

        if (node instanceof HTMLElement && canScroll(node, deltaX, deltaY)) return node;
    }

    return undefined;
};
