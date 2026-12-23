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
import {MarkdownRenderer} from "./MarkdownRenderer";

describe("a reply's Markdown", () => {
    it("opens a link in a new tab, which can't reach back to the page", () => {
        render(<MarkdownRenderer content="See [the docs](https://example.com/docs)." />);

        const link = screen.getByRole("link", {name: "the docs"});

        expect(link).toHaveAttribute("href", "https://example.com/docs");
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
        expect(link).not.toHaveAttribute("node");
    });

    it("keeps a footnote's links out of new tabs", () => {
        render(<MarkdownRenderer content={"A claim[^1].\n\n[^1]: Its source."} />);

        for (const link of screen.getAllByRole("link")) expect(link).not.toHaveAttribute("target");
    });

    it("keeps a line break in a paragraph and in a list item, once, forced or not", () => {
        const {container} = render(<MarkdownRenderer content={"One\ntwo  \nthree\n\n1. **Title**\n   text\n2. plain"} />);

        expect(container.querySelector("p")?.innerHTML.replaceAll("\n", "")).toBe("One<br>two<br>three");
        expect(container.querySelector("li")?.innerHTML.replaceAll("\n", "")).toBe("<strong>Title</strong><br>text");
    });

    it("leaves a code block's lines alone", () => {
        const {container} = render(<MarkdownRenderer content={"```\nline one\nline two\n```"} />);

        expect(container.querySelector("code")?.textContent).toBe("line one\nline two\n");
    });

    it("puts a table in a box of its own, which scrolls when the table is wider than the chat", () => {
        render(<MarkdownRenderer content={"| Trial | Enrolment |\n|---|--:|\n| NCT05035095 | 1407 |"} />);

        expect(screen.getByRole("table").parentElement).toHaveClass("table-scroll");
        expect(screen.getByRole("cell", {name: "1407"})).toHaveStyle({textAlign: "right"});
    });
});
