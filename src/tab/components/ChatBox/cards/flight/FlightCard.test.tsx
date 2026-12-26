/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

// @vitest-environment jsdom
import React, {ReactElement} from "react";
import {act, fireEvent, render, screen} from "@testing-library/react";
import {describe, expect, it, vi} from "vitest";
import {OpenLargeContext} from "../openLarge";
import {FlightCard} from "./FlightCard";
import {FlightData, readFlight} from "./flightData";
import {LONDON_NEW_YORK, minutesAgo, unseen} from "./flights.testData";

vi.mock("../../../../privilegedAPIs/privilegedAPIs", () => ({polyfillRuntimeSendMessage: vi.fn(async () => undefined)}));

vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
});

const show = async (data: unknown, openLarge = vi.fn<(card: ReactElement) => void>()) => {
    const shown = render(<OpenLargeContext.Provider value={openLarge}><FlightCard data={readFlight(data) as FlightData} /></OpenLargeContext.Provider>);

    await act(async () => {});

    return {...shown, openLarge};
};

const barOf = (container: HTMLElement) => container.querySelector<HTMLElement>(".flight-progress > span")?.style.width;

describe("a flight card", () => {
    it("shows a flight in the air: where it is, how far it has come, and its figures", async () => {
        const {container} = await show(LONDON_NEW_YORK);

        expect(screen.getByText("BA117, London to New York")).toBeInTheDocument();
        expect(screen.getByText("British Airways · Boeing 777-200")).toBeInTheDocument();
        expect(screen.getByText("In the air")).toHaveClass("heard");
        expect(screen.getByText("Altitude").parentElement).toHaveTextContent("Altitude36,000 ft");
        expect(parseFloat(barOf(container) ?? "")).toBeCloseTo(36, 0);
        expect(container.querySelector(".flight-plane")).toBeInTheDocument();
        expect(container.querySelector(".flight-flown")?.getAttribute("d")).toMatch(/^M/);
        expect(screen.getByRole("link", {name: "adsb.fi"})).toHaveAttribute("href", "https://adsb.fi");
    });

    it("says when it was last seen, and is no longer shown as heard", async () => {
        await show({...LONDON_NEW_YORK, live: {...LONDON_NEW_YORK.live, seenAt: minutesAgo(40)}});

        expect(screen.getByText("Out of range")).not.toHaveClass("heard");
        expect(screen.getByText(/^Last seen at 19:20, London time/)).toBeInTheDocument();
    });

    it("shows one no receiver hears without a plane, a path or figures", async () => {
        const {container} = await show(unseen());

        expect(screen.getByText("Not seen in the air")).toBeInTheDocument();
        expect(container.querySelector(".flight-progress")).toHaveClass("unknown");
        expect(container.querySelector(".flight-plane")).not.toBeInTheDocument();
        expect(container.querySelector(".flight-flown")).toHaveAttribute("d", "");
        expect(container.querySelector(".flight-route")?.getAttribute("d")).toMatch(/^M/);
        expect(screen.queryByText("Altitude")).not.toBeInTheDocument();
    });

    it("shows one that has landed all the way there, and opens large", async () => {
        const {container, openLarge, unmount} = await show({...LONDON_NEW_YORK, live: {...LONDON_NEW_YORK.live, lat: 41.5, lng: -70, seenAt: minutesAgo(90)}});

        expect(screen.getByText("Probably landed")).toBeInTheDocument();
        expect(barOf(container)).toBe("100%");
        fireEvent.click(screen.getByRole("button", {name: "Open large"}));
        unmount();
        render(openLarge.mock.calls[0][0]);
        await act(async () => {});
        expect(screen.getByText("BA117, London to New York")).toBeInTheDocument();
        expect(screen.queryByRole("button", {name: "Open large"})).not.toBeInTheDocument();
    });
});
