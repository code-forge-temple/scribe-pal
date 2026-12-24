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

    it("follows a link to a footnote or a heading in the text itself, and leaves the page's address", () => {
        const scrolledTo: Element[] = [];

        // jsdom doesn't scroll.
        Element.prototype.scrollIntoView = vi.fn(function (this: Element) { scrolledTo.push(this); });
        render(<MarkdownRenderer content={"[How to run it?](#how-to-run-it) [Nowhere](#nowhere) A claim[^1].\n\n## How to run it?\n\n[^1]: Its source."} />);

        expect(fireEvent.click(screen.getByRole("link", {name: "How to run it?"}))).toBe(false);
        expect(fireEvent.click(screen.getByRole("link", {name: "Nowhere"}))).toBe(false);
        fireEvent.click(screen.getByRole("link", {name: "1"}));

        expect(scrolledTo).toEqual([screen.getByRole("heading", {name: "How to run it?"}), screen.getByText("Its source.").closest("li")]);
    });

    it("draws code of a language it doesn't know as it is", () => {
        const {container} = render(<MarkdownRenderer content={"```klingon\nqapla' = 1\n```"} />);

        expect(container.querySelector("pre")?.textContent).toBe("qapla' = 1");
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

    it("draws formulas, which Markdown leaves alone, and shows one with a mistake as it is written", () => {
        const {container} = render(<MarkdownRenderer content={"Here $a_1 * b_2 * c$ and $\\frac{1}{$ cost $5.\n\n| Norm |\n|---|\n| $|x|$ |"} />);
        const [first, norm, ...others] = container.querySelectorAll("math");

        expect(first.querySelectorAll("msub")).toHaveLength(2);
        expect(norm.closest("td")).toHaveTextContent("|x|");
        expect(others).toHaveLength(0);
        expect(container.querySelector("em")).toBeNull();
        expect(container.querySelector("p")).toHaveTextContent(/and \$\\frac\{1\}\{\$ cost \$5\.$/);
    });

    it("puts a displayed formula on lines of its own, without an empty one after it", () => {
        const {container} = render(<MarkdownRenderer content={"So:\n$$x = 1$$\nand on.\nNext."} />);

        expect(container.querySelector(".formula.display math")?.getAttribute("display")).toBe("block");
        expect(container.querySelectorAll("br")).toHaveLength(1);
    });

    it("keeps links and images from outside out of formulas", () => {
        const {container} = render(<MarkdownRenderer content={"$\\href{https://example.com}{x}$ $\\includegraphics{https://example.com/x.png}$"} />);

        expect(container.querySelector("a, img")).toBeNull();
    });
});
