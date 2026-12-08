/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import React from "react";
import {describe, expect, it, vi} from "vitest";
import {fireEvent, render, screen} from "@testing-library/react";
import {CommandSuggestion} from "./CommandSuggestion";

const card = (state: "open" | "ran" | "skipped" | "suggested", disabled = false) => {
    const onRun = vi.fn();
    const onSkip = vi.fn();

    render(<CommandSuggestion command="medical-analysis" text="what does @attached-files show?" state={state} disabled={disabled} onRun={onRun} onSkip={onSkip} />);

    return {onRun, onSkip};
};

describe("a command suggestion", () => {
    it("asks to run the command, with Run and Skip", () => {
        const {onRun, onSkip} = card("open");

        expect(screen.getByText(/what does @attached-files show\?/)).toBeInTheDocument();

        fireEvent.click(screen.getByText("Run"));
        fireEvent.click(screen.getByText("Skip"));

        expect(onRun).toHaveBeenCalledOnce();
        expect(onSkip).toHaveBeenCalledOnce();
    });

    it("can't be run while a reply is on its way", () => {
        card("open", true);

        expect(screen.getByText("Run")).toBeDisabled();
        expect(screen.getByText("Skip")).toBeDisabled();
    });

    it("says what became of it once answered", () => {
        card("ran");

        expect(screen.getByText(/^Ran/)).toBeInTheDocument();
        expect(screen.queryByText("Run")).not.toBeInTheDocument();
    });
});
