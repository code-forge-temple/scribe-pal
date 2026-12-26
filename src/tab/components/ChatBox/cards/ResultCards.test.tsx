/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

// @vitest-environment jsdom
import React from "react";
import {render, screen} from "@testing-library/react";
import {expect, it, vi} from "vitest";
import {LONDON_NEW_YORK} from "./flight/flights.testData";
import {ResultCards} from "./ResultCards";

vi.mock("./flight/FlightCard", () => ({FlightCard: () => { throw new Error("a card's bug"); }}));

it("shows a line in place of a card that fails, and the others beside it", () => {
    // React reports what the boundary catches.
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(<ResultCards results={{label: "", content: "", receivedAt: 0, cards: [{card: "flight", data: LONDON_NEW_YORK}, {card: "Chart", data: "none"}]}} />);

    expect(screen.getAllByRole("note").map((note) => note.textContent)).toEqual([
        "Something went wrong while drawing this card.",
        "The result's chart can't be drawn: its data isn't in a form ScribePal reads.",
    ]);
    vi.restoreAllMocks();
});
