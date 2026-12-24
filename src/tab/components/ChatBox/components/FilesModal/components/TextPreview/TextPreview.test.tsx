/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import React from "react";
import {describe, expect, it} from "vitest";
import {render, screen} from "@testing-library/react";
import {TextPreview} from "./TextPreview";

const plainText = () => screen.queryByRole("textbox", {name: "File content"});

const csv = (rows: number, columns: number) => Array.from({length: rows}, (_, row) => Array.from({length: columns}, (_, column) => `${row}-${column}`).join()).join("\n");

describe("a text file's preview", () => {
    it("formats Markdown, joining the lines of a paragraph", () => {
        const {container} = render(<TextPreview name="notes.md" text={"# Notes\n\nOne line\nand the same one."} />);

        expect(screen.getByRole("heading", {name: "Notes"})).toBeInTheDocument();
        expect(container.querySelector("p")?.innerHTML).toBe("One line\nand the same one.");
        expect(plainText()).not.toBeInTheDocument();
    });

    it("shows a CSV as a table, its first row the header", () => {
        render(<TextPreview name="costs.CSV" text={"City;Amount\nLondon;1,50\nTokyo"} />);

        expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["City", "Amount"]);
        expect(screen.getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["London", "1,50", "Tokyo", ""]);
        expect(screen.queryByRole("note")).not.toBeInTheDocument();
    });

    it("shows the start of a large table, and says so", () => {
        const long = render(<TextPreview name="long.csv" text={csv(502, 2)} />);

        // By selector: finding 1000 cells by their role takes seconds.
        expect(long.container.querySelectorAll("tr")).toHaveLength(501);
        expect(long.getByText("Only the first 500 rows are shown.")).toBeInTheDocument();
        long.unmount();

        const wide = render(<TextPreview name="wide.csv" text={csv(3, 51)} />);

        expect(wide.container.querySelectorAll("th")).toHaveLength(50);
        expect(wide.getByText("Only the first 50 columns are shown.")).toBeInTheDocument();
    });

    it("shows code in colour, word for word", () => {
        const code = "const answer = 42; // the answer\n\nexport default answer;\n";
        const {container} = render(<TextPreview name="answer.ts" text={code} />);

        expect(container.querySelector("pre")?.textContent).toBe(code);
        expect(screen.getByText("const")).toHaveStyle({color: "hsl(286, 60%, 67%)"});
        expect(plainText()).not.toBeInTheDocument();
    });

    it.each([
        ["a text file", "README", "# Not Markdown by its name"],
        ["a large Markdown file", "large.md", `# Large\n${"x".repeat(100_000)}`],
        ["a large code file", "large.ts", `const a = "${"x".repeat(100_000)}";`],
        ["an empty CSV", "empty.csv", ""],
    ])("shows %s as it is", (_what, name, text) => {
        render(<TextPreview name={name} text={text} />);

        expect(plainText()).toHaveValue(text);
    });
});
