/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import React from "react";
import {describe, expect, it} from "vitest";
import {render} from "@testing-library/react";
import {HighlightedCode} from "./HighlightedCode";

const coloured = (code: string, language: string) => {
    const {container} = render(<HighlightedCode code={code} language={language} />);

    expect(container.querySelector("pre")?.textContent).toBe(code);

    return [...container.querySelectorAll("span")].filter((span) => span.style.color).map((span) => span.textContent);
};

describe("highlighted code", () => {
    it.each([
        ["javascript", "const a = 1;", ["const", "=", "1", ";"]],
        ["py", "import os", ["import"]],
        ["rust", "let x = 1;", ["let", "=", "1", ";"]],
    ])("prepares %s when code in it first appears", (language, code, words) => {
        expect(coloured(code, language)).toEqual(expect.arrayContaining(words));
    });

    it("colours the styles and scripts inside HTML", () => {
        expect(coloured("<style>a { color: red }</style><script>const b = 2;</script>", "html")).toEqual(expect.arrayContaining(["color", "const", "2"]));
    });

    it("shows a language it doesn't know as it is", () => {
        expect(coloured("const a = 1;", "klingon")).toEqual([]);
    });

    it("isn't upset by a name of the library's own extras, prepared already", () => {
        expect(() => coloured("const a = 1;", "js-templates")).not.toThrow();
    });
});
