/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import React from "react";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {createEvent, fireEvent, render, screen} from "@testing-library/react";
import {useFileDrop} from "./useFileDrop";

type DragType = "dragEnter" | "dragOver" | "dragLeave" | "drop";

const NOTES = new File(["a"], "notes.md");

const onFiles = vi.fn();
const onPageEvent = vi.fn();

const PAGE_EVENTS = ["dragenter", "dragover", "dragleave", "drop"];

const Target = () => {
    const {isOver, dropHandlers} = useFileDrop(onFiles);

    return <div data-testid="target" className={isOver ? "over" : ""} {...dropHandlers}><p>child</p></div>;
};

const target = () => screen.getByTestId("target");

const isOver = () => target().className === "over";

/** Whether the handlers took the event, so that the browser doesn't open the file. */
const drag = (type: DragType, {on = target(), to = null, types = ["Files"], files = [NOTES]}: {on?: Element; to?: Element | null; types?: string[]; files?: File[]} = {}) => {
    const event = createEvent[type](on, {dataTransfer: {types, files}});

    // jsdom has no drag events of its own, which would carry it.
    Object.defineProperty(event, "relatedTarget", {value: to});
    fireEvent(on, event);

    return event.defaultPrevented;
};

describe("useFileDrop", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        PAGE_EVENTS.forEach((type) => document.addEventListener(type, onPageEvent));
        render(<Target />);
    });

    afterEach(() => PAGE_EVENTS.forEach((type) => document.removeEventListener(type, onPageEvent)));

    it("takes the dropped files, and the page hears nothing of them", () => {
        const second = new File(["b"], "b.txt");

        expect(drag("dragEnter")).toBe(true);
        expect(drag("dragOver")).toBe(true);
        expect(isOver()).toBe(true);
        expect(drag("drop", {files: [NOTES, second]})).toBe(true);
        expect(isOver()).toBe(false);
        expect(onFiles).toHaveBeenCalledExactlyOnceWith([NOTES, second]);
        expect(onPageEvent).not.toHaveBeenCalled();
    });

    it("stays marked while the files move over its children, until they leave it", () => {
        const child = screen.getByText("child");

        drag("dragOver");
        drag("dragLeave", {to: child});
        expect(isOver()).toBe(true);

        drag("dragLeave", {on: child, to: target()});
        expect(isOver()).toBe(true);

        drag("dragLeave", {to: document.body});
        expect(isOver()).toBe(false);
    });

    it("is no longer marked once the drag leaves the window or is cancelled", () => {
        drag("dragOver");
        drag("dragLeave", {on: screen.getByText("child"), to: null});
        expect(isOver()).toBe(false);
    });

    it("leaves dragged text to the browser", () => {
        const text = {types: ["text/plain"], files: []};

        expect(drag("dragOver", text)).toBe(false);
        expect(isOver()).toBe(false);
        expect(drag("drop", text)).toBe(false);
        expect(onFiles).not.toHaveBeenCalled();
        expect(onPageEvent).toHaveBeenCalledTimes(2);
    });
});
