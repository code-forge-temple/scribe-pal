/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {parseCsv} from "./csv";

describe("reading CSV", () => {
    it.each([
        ["commas", "a,b\n1,2", [["a", "b"], ["1", "2"]]],
        ["semicolons, with decimal commas", "City;Amount\nLondon;1,50\n", [["City", "Amount"], ["London", "1,50"]]],
        ["tabs", "a\tb\r\n1, 2\t3\r\n", [["a", "b"], ["1, 2", "3"]]],
        ["delimiters and line breaks inside quotes", "a,b\n\"x, y\",\"two\nlines\"", [["a", "b"], ["x, y", "two\nlines"]]],
        ["quotes inside quotes", "a\n\"she said \"\"go\"\"\"", [["a"], ["she said \"go\""]]],
        ["empty cells, and no row for an empty line", "a,b,c\n,,3\n\n1,,\n", [["a", "b", "c"], ["", "", "3"], ["1", "", ""]]],
        ["a quote that isn't closed, or not at the end, as it stands", "a,b\n\"open,2\n\"x\" y,3", [["a", "b"], ["\"open", "2"], ["\"x\" y", "3"]]],
    ])("separated by %s", (_what, text, rows) => {
        expect(parseCsv(text, 10)).toEqual({rows, hasMore: false});
    });

    it("stops at the most rows asked for, and says whether there are more", () => {
        expect(parseCsv("a\n1\n2\n3", 3)).toEqual({rows: [["a"], ["1"], ["2"]], hasMore: true});
        expect(parseCsv("a\n1\n2\n\n", 3)).toEqual({rows: [["a"], ["1"], ["2"]], hasMore: false});
    });

    it("reads a large file from its start only, without the row it stops in", () => {
        const row = `${"x".repeat(1000)},${"y".repeat(999)}\n`;
        const {rows, hasMore} = parseCsv(row.repeat(1500), 5000);

        expect(rows).toHaveLength(999);
        expect(rows.at(-1)?.[1]).toHaveLength(999);
        expect(hasMore).toBe(true);
    });

    it("has no rows for an empty text", () => {
        expect(parseCsv("", 10)).toEqual({rows: [], hasMore: false});
    });
});
