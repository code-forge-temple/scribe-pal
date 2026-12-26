/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom
import React, {ReactElement} from "react";
import {act, fireEvent, render, screen} from "@testing-library/react";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {CommandResults} from "../../../../utils/types";
import {OpenLargeContext} from "../openLarge";
import {ResultCards} from "../ResultCards";
import {TOKYO, WORLD} from "./earthquakes.testData";
import {PLAY_MS} from "./quakeTimes";

vi.mock("../../../../privilegedAPIs/privilegedAPIs", () => ({polyfillRuntimeSendMessage: () => Promise.resolve({success: false})}));

type Report = (entries: Partial<IntersectionObserverEntry>[]) => void;

const watching = new Set<Report>();

const stubBrowser = (prefersReducedMotion = false) => {
    vi.stubGlobal("ResizeObserver", class { observe = vi.fn(); disconnect = vi.fn(); });
    vi.stubGlobal("matchMedia", () => ({matches: prefersReducedMotion}));
    vi.stubGlobal("IntersectionObserver", class {
        constructor (private readonly report: Report) {}

        observe () { watching.add(this.report); }

        disconnect () { watching.delete(this.report); }
    });
};

const height = (px: number) => ({height: px}) as DOMRectReadOnly;

/** Scrolls until this share of the map is in view, in a chat 600 px high. */
const scrollTo = (share: number, mapHeight = 300) => act(() => {
    for (const report of [...watching]) report([{intersectionRatio: share, intersectionRect: height(share * mapHeight), rootBounds: height(600)}]);
});

const finish = () => act(() => { vi.advanceTimersByTime(PLAY_MS); });

const resultOf = (data: unknown, receivedAt = Date.now()): CommandResults => ({label: "", content: "", receivedAt, cards: [{card: "earthquake", data}]});

// Its own data each time: a result plays once.
const tokyo = (receivedAt?: number) => resultOf({...TOKYO}, receivedAt);

const show = (results: CommandResults, openLarge = vi.fn<(card: ReactElement) => void>()) => ({
    ...render(<OpenLargeContext.Provider value={openLarge}><ResultCards results={results} /></OpenLargeContext.Provider>),
    openLarge,
});

const stage = () => document.querySelector(".quake-marks")?.getAttribute("class");

const marks = () => [...document.querySelectorAll<SVGCircleElement>(".quake-mark")];

const waves = () => document.querySelectorAll(".quake-glow").length;

describe("the quakes on a map", () => {
    beforeEach(() => {
        vi.useFakeTimers({toFake: ["setTimeout", "clearTimeout"]});
        stubBrowser();
        watching.clear();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it("appear one after another once half of the map is in view, and leave it plain", () => {
        show(tokyo());
        scrollTo(0.4);
        expect(stage()).toBe("quake-marks waiting");

        scrollTo(0.5);
        expect(stage()).toBe("quake-marks playing");
        expect(marks().map((mark) => mark.style.animationDelay), "the older one, listed last, first").toEqual(["110ms", "0ms"]);
        expect(waves()).toBe(2);

        finish();
        expect(stage()).toBe("quake-marks over");
        expect(marks().map((mark) => mark.style.length), "nothing left on them").toEqual([0, 0]);
        expect(document.querySelector(".quake-waves")).toBeNull();
        expect(watching.size).toBe(0);
    });

    it("of a map higher than the chat appear once it fills half of the chat", () => {
        show(tokyo());
        scrollTo(0.05, 4000);
        expect(stage()).toBe("quake-marks waiting");
        scrollTo(0.08, 4000);
        expect(stage()).toBe("quake-marks playing");
    });

    it("don't play again when the chat box was minimized, unless they weren't seen yet", () => {
        const results = tokyo();

        show(results).unmount();

        const {unmount} = show(results);

        scrollTo(1);
        expect(stage()).toBe("quake-marks playing");
        unmount();

        show(results);
        expect(stage()).toBe("quake-marks over");
    });

    it("don't play for a result from an earlier page, or one that doesn't say when it came", () => {
        const {unmount} = show(tokyo(performance.timeOrigin - 1));

        expect(stage()).toBe("quake-marks over");
        unmount();

        show({...tokyo(), receivedAt: undefined});
        expect(stage()).toBe("quake-marks over");
        expect(marks()).toHaveLength(2);
    });

    it("play each time the map is opened large, also from an earlier page", () => {
        const {openLarge, unmount} = show(tokyo(0));

        fireEvent.click(screen.getByRole("button", {name: "Open large"}));
        unmount();

        for (let opened = 0; opened < 2; opened++) {
            const large = render(openLarge.mock.calls[0][0]);

            scrollTo(1);
            expect(stage()).toBe("quake-marks playing");
            finish();
            expect(stage()).toBe("quake-marks over");
            large.unmount();
        }
    });

    it("send out waves of the world's only when strong", () => {
        show(resultOf({...WORLD}));
        scrollTo(1);
        expect(marks()).toHaveLength(3);
        expect(waves()).toBe(1);
    });

    it("are all there at once for a user who prefers less motion", () => {
        stubBrowser(true);
        show(tokyo());
        expect(stage()).toBe("quake-marks over");
        expect(marks()).toHaveLength(2);
    });

    it("have nothing to wait for when there are none", () => {
        show(resultOf({...TOKYO, quakes: []}));
        expect(stage()).toBe("quake-marks over");
        expect(watching.size).toBe(0);
    });
});
