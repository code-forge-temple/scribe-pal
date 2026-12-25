/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useCallback, useRef} from "react";
import {wheelTarget} from "../utils/wheelTarget";

// Less is a finger resting on a touchpad.
const MIN_SCROLL_UP_PX = 2;

export function useAutoScroll () {
    // Not a state: the effect of a render from before the user scrolled up can run after it, and would still follow the reply.
    const isFollowingRef = useRef(true);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingRef = useRef<Element | null>(null);
    // Last scrollTop we know about (set by our own scrolls or the previous event).
    // A `scroll` event only counts as a user interrupt when scrollTop drops below
    // this — content growth and our performScroll never scroll the view *up*.
    const lastScrollTopRef = useRef(0);
    const delay = 200;

    const performScroll = (chatDiv: Element | null) => {
        if (!chatDiv) return;

        chatDiv.scrollTop = chatDiv.scrollHeight;
        lastScrollTopRef.current = chatDiv.scrollTop;
    };

    const scrollToEnd = useCallback((chatDiv: Element | null) => {
        isFollowingRef.current = true;
        performScroll(chatDiv);
    }, []);

    /** While the chat gets smaller; returns what stops it. When it gets larger, the user may have opened a fold in it, which would move away. */
    const keepEndInView = useCallback((chatDiv: Element) => {
        let last = {inlineSize: 0, blockSize: 0};
        const sizes = new ResizeObserver(([{borderBoxSize: [size]}]) => {
            const isSmaller = size.inlineSize < last.inlineSize || size.blockSize < last.blockSize;

            last = size;

            if (isSmaller && isFollowingRef.current) performScroll(chatDiv);
        });

        sizes.observe(chatDiv);

        return () => sizes.disconnect();
    }, []);

    const stopFollowing = () => {
        isFollowingRef.current = false;
        pendingRef.current = null;
    };

    const updateScroll = useCallback(
        (chatDiv: Element | null) => {
            if (!chatDiv || !isFollowingRef.current) {
                return;
            }

            // Always remember the latest container so the trailing scroll below
            // catches content that streamed in during the throttle window (a fast
            // model can finish an entire response inside one `delay`).
            pendingRef.current = chatDiv;

            if (timerRef.current === null) {
                performScroll(chatDiv);

                timerRef.current = setTimeout(() => {
                    timerRef.current = null;

                    if (pendingRef.current) {
                        performScroll(pendingRef.current);

                        pendingRef.current = null;
                    }
                }, delay);
            }
        },
        []
    );

    const userInterruptAutoScroll = useCallback(
        (event: Event) => {
            const target = event.target as HTMLElement;
            const previousScrollTop = lastScrollTopRef.current;

            lastScrollTopRef.current = target.scrollTop;

            const atBottom = Math.abs(target.scrollHeight - (target.scrollTop + target.clientHeight)) < 5;
            const scrolledUp = target.scrollTop < previousScrollTop - MIN_SCROLL_UP_PX;

            if (!atBottom && scrolledUp) {
                stopFollowing();
            }
        },
        []);

    // Before the chat has moved: with smooth scrolling it starts slowly, and a scroll to the end in that time would cancel it.
    const wheelInterruptAutoScroll = useCallback((event: WheelEvent) => {
        if (event.deltaY < -MIN_SCROLL_UP_PX && !event.ctrlKey && wheelTarget(event) === event.currentTarget) {
            stopFollowing();
        }
    }, []);

    return {updateScroll, scrollToEnd, keepEndInView, userInterruptAutoScroll, wheelInterruptAutoScroll};
}
