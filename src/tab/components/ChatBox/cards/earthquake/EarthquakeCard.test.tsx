/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

// @vitest-environment jsdom
import React, {ReactElement} from "react";
import {act, fireEvent, render, screen, within} from "@testing-library/react";
import {beforeEach, describe, expect, it, vi} from "vitest";
import {MESSAGE_TYPES} from "../../../../../common/constants";
import {OpenLargeContext} from "../openLarge";
import {EarthquakeCard} from "./EarthquakeCard";
import {EarthquakeData, readEarthquakes} from "./earthquakeData";
import {TOKYO, WORLD} from "./earthquakes.testData";

const {sendMessage} = vi.hoisted(() => ({sendMessage: vi.fn()}));

vi.mock("../../../../privilegedAPIs/privilegedAPIs", () => ({polyfillRuntimeSendMessage: sendMessage}));

const Observer = class {
    observe = vi.fn();
    disconnect = vi.fn();
};

vi.stubGlobal("ResizeObserver", Observer);
vi.stubGlobal("IntersectionObserver", Observer);
vi.stubGlobal("matchMedia", () => ({matches: false}));

const read = (data: unknown) => readEarthquakes(data) as EarthquakeData;

const show = async (data: EarthquakeData, openLarge = vi.fn<(card: ReactElement) => void>()) => {
    const shown = render(<OpenLargeContext.Provider value={openLarge}><EarthquakeCard data={data} /></OpenLargeContext.Provider>);

    await act(async () => {});

    return {...shown, openLarge};
};

describe("an earthquake card", () => {
    beforeEach(() => {
        sendMessage.mockReset();
        sendMessage.mockResolvedValue({success: false, error: "gone"});
    });

    it("shows its quakes without the land's outline, which the next card asks for again", async () => {
        const {container, unmount} = await show(read(WORLD));

        expect(container.querySelectorAll(".quake-mark")).toHaveLength(3);
        expect(container.querySelector(".world-map-land")).toHaveAttribute("d", "");
        unmount();

        sendMessage.mockResolvedValue({success: true, outline: {rings: [[100, 0, 140, 0, 140, 40]], borders: []}});

        const next = await show(read(WORLD));

        expect(sendMessage).toHaveBeenLastCalledWith({type: MESSAGE_TYPES.READ_LAND_OUTLINE});
        expect(next.container.querySelector(".world-map-land")?.getAttribute("d")).toMatch(/^M.+Z$/);
    });

    it("lists the strongest, with links to their pages", async () => {
        await show(read(WORLD));

        const [strongest, , latest] = within(screen.getByRole("list", {name: "The strongest"})).getAllByRole("listitem");

        expect(strongest).toHaveTextContent(/^6\.854 km W of Atka, AlaskaPAGER yellowTsunami info/);
        expect(within(strongest).getAllByRole("link").map((link) => link.textContent)).toEqual(["Tsunami info"]);
        expect(within(latest).getByRole("link")).toHaveAttribute("href", "https://earthquake.usgs.gov/a");
        expect(screen.getByRole("link", {name: "USGS"})).toBeInTheDocument();
        expect(screen.queryByRole("link", {name: "CC BY 4.0"})).not.toBeInTheDocument();
    });

    it("names the place searched, credits EMSC with its licence, and opens large", async () => {
        const {container, openLarge, unmount} = await show(read(TOKYO));

        expect(container.querySelector(".map-place")).toHaveTextContent("Tokyo");
        expect(container.querySelector(".quake-area")).toBeInTheDocument();
        expect(screen.getByRole("link", {name: "CC BY 4.0"})).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", {name: "Open large"}));
        unmount();
        render(openLarge.mock.calls[0][0]);
        await act(async () => {});
        expect(screen.getByText("Earthquakes near Tokyo")).toBeInTheDocument();
        expect(screen.queryByRole("button", {name: "Open large"})).not.toBeInTheDocument();
    });

    it("says when there were none, on the map of where they were looked for", async () => {
        const {container} = await show(read({...TOKYO, quakes: []}));

        expect(screen.getByRole("note")).toHaveTextContent("No earthquakes of M3+ within 300 km of Tokyo, Japan in the past 30 days.");
        expect(screen.queryByRole("list")).not.toBeInTheDocument();
        expect(container.querySelector(".quake-area")).toBeInTheDocument();
    });
});
