/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

// @vitest-environment jsdom
import {act, renderHook} from "@testing-library/react";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {useAutoScroll} from "./useAutoScroll";

const HEIGHT = 100;

// jsdom lays nothing out.
const makeScroller = (contentHeight: number) => {
    const size = {content: contentHeight};
    const log = document.createElement("div");
    let top = 0;

    log.style.overflowY = "auto";

    Object.defineProperties(log, {
        clientHeight: {value: HEIGHT},
        scrollHeight: {get: () => size.content},
        scrollTop: {get: () => top, set: (value: number) => { top = Math.max(0, Math.min(value, size.content - HEIGHT)); }},
    });

    return {log, grow: (by: number) => { size.content += by; }};
};

const startReply = () => {
    const {log, grow} = makeScroller(1000);
    const {result} = renderHook(() => useAutoScroll());

    log.addEventListener("wheel", (event) => result.current.wheelInterruptAutoScroll(event));

    return {
        log,
        hook: result,
        write: () => act(() => {
            grow(20);
            result.current.updateScroll(log);
        }),
        scrollTo: (top: number) => act(() => {
            log.scrollTop = top;
            result.current.userInterruptAutoScroll({target: log} as unknown as Event);
        }),
    };
};

describe("the chat's scrolling while a reply is written", () => {
    beforeEach(() => { vi.useFakeTimers(); });

    afterEach(() => { vi.useRealTimers(); });

    it("follows it to its last word", () => {
        const {log, write} = startReply();

        write();
        write();
        act(() => { vi.runAllTimers(); });
        expect(log.scrollTop).toBe(940);
    });

    it("stays where the user scrolled up to, until they ask for the end again", () => {
        const {log, hook, write, scrollTo} = startReply();

        write();
        write();
        expect(log.style.getPropertyValue("overflow-anchor")).toBe("none");

        const {updateScroll} = hook.current;

        scrollTo(500);
        expect(log.style.getPropertyValue("overflow-anchor"), "the browser keeps the user's place").toBe("");
        // The effect of the render before the scroll: React runs it only now.
        act(() => updateScroll(log));
        act(() => { vi.runAllTimers(); });
        expect(log.scrollTop).toBe(500);

        write();
        act(() => { vi.runAllTimers(); });
        expect(log.scrollTop).toBe(500);

        act(() => hook.current.scrollToEnd(log));
        expect(log.scrollTop).toBe(960);
        write();
        act(() => { vi.runAllTimers(); });
        expect(log.scrollTop).toBe(980);
    });

    it("keeps the end in view in a chat that gets smaller, unless the user scrolled up", () => {
        const {log, hook, write, scrollTo} = startReply();
        let resize: (inlineSize: number, blockSize: number) => void = () => {};

        vi.stubGlobal("ResizeObserver", class {
            observe = vi.fn();

            constructor (onResize: (entries: unknown[]) => void) {
                resize = (inlineSize, blockSize) => onResize([{borderBoxSize: [{inlineSize, blockSize}]}]);
            }
        });
        hook.current.keepEndInView(log);
        write();
        resize(500, 100);

        log.scrollTop = 800;
        resize(500, 150);
        expect(log.scrollTop, "larger").toBe(800);
        resize(500, 120);
        expect(log.scrollTop, "lower").toBe(920);
        log.scrollTop = 800;
        resize(460, 120);
        expect(log.scrollTop, "narrower").toBe(920);

        scrollTo(500);
        resize(460, 100);
        expect(log.scrollTop).toBe(500);
        vi.unstubAllGlobals();
    });

    it("stops at the turn of the wheel up, before the chat has moved", () => {
        const {log, write} = startReply();

        write();
        log.dispatchEvent(new WheelEvent("wheel", {deltaY: -100}));
        write();
        act(() => { vi.runAllTimers(); });
        expect(log.scrollTop).toBe(920);
    });

    it("goes on when the wheel turns down, zooms, or is taken by something in the chat", () => {
        const {log, write} = startReply();
        const {log: codeBlock} = makeScroller(300);

        log.append(codeBlock);
        write();
        codeBlock.scrollTop = 200;
        codeBlock.dispatchEvent(new WheelEvent("wheel", {deltaY: -100, bubbles: true}));
        log.dispatchEvent(new WheelEvent("wheel", {deltaY: 100}));
        log.dispatchEvent(new WheelEvent("wheel", {deltaY: -100, ctrlKey: true}));

        const zoomed = new WheelEvent("wheel", {deltaY: -100, cancelable: true});

        zoomed.preventDefault();
        log.dispatchEvent(zoomed);
        write();
        act(() => { vi.runAllTimers(); });
        expect(log.scrollTop).toBe(940);
    });
});
