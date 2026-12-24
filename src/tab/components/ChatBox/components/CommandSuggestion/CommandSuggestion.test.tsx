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
import {AttachedFile} from "../../../../utils/types";
import {CommandSuggestion} from "./CommandSuggestion";

const SCAN: AttachedFile = {id: "f1", name: "scan.png", mimeType: "image/png", size: 10, kind: "image"};
const REPORT: AttachedFile = {id: "f2", name: "report.pdf", mimeType: "application/pdf", size: 10, kind: "binary"};

type CardOptions = {text?: string; disabled?: boolean; files?: AttachedFile[]};

const card = (state: "open" | "ran" | "skipped" | "suggested", {text = "what does @attached-files show?", disabled = false, files}: CardOptions = {}) => {
    const onRun = vi.fn();
    const onSkip = vi.fn();
    const onViewFile = vi.fn();

    render(
        <CommandSuggestion
            command="medical-analysis"
            text={text}
            state={state}
            files={files}
            disabled={disabled}
            onRun={onRun}
            onSkip={onSkip}
            onViewFile={onViewFile}
        />
    );

    return {onRun, onSkip, onViewFile};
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

    it.each([
        ["what does it show?", "Run /medical-analysis: what does it show?"],
        ["compare both scans.", "Run /medical-analysis: compare both scans."],
        ["the wrist", "Run /medical-analysis: the wrist?"],
        ["", "Run /medical-analysis?"],
    ])("asks with one closing mark: %j", (text, question) => {
        card("open", {text});

        expect(document.querySelector(".command-suggestion-question")?.textContent).toBe(question);
    });

    it("can't be run while a reply is on its way", () => {
        card("open", {disabled: true});

        expect(screen.getByText("Run")).toBeDisabled();
        expect(screen.getByText("Skip")).toBeDisabled();
    });

    it("names the files it passes on, and opens the one clicked", () => {
        const files = [SCAN, REPORT];
        const {onRun, onViewFile} = card("open", {files});

        fireEvent.click(screen.getByText("report.pdf"));
        expect(screen.getByText("scan.png")).toBeInTheDocument();
        expect(onViewFile).toHaveBeenCalledExactlyOnceWith(files, "f2");
        expect(onRun).not.toHaveBeenCalled();
    });

    it("says what became of it once answered", () => {
        card("ran");

        expect(screen.getByText(/^Ran/)).toBeInTheDocument();
        expect(screen.queryByText("Run")).not.toBeInTheDocument();
    });
});
