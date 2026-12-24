/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {markFormulas, placeFormulas} from "./formulas";

const formulasIn = (text: string) => markFormulas(text).formulas.map(({tex}) => tex);

describe("finding formulas in a text", () => {
    it.each([
        ["Euler: $e^{i\\pi} + 1 = 0$.", ["e^{i\\pi} + 1 = 0"]],
        ["$$\\int_0^1 x\\,dx$$", ["\\int_0^1 x\\,dx"]],
        ["\\(a_1 * b_2\\) and \\[\nx = 1\n\\]", ["a_1 * b_2", "\nx = 1\n"]],
        ["$a$, $b$ and the $n$-th, f(x)=$x^2$", ["a", "b", "n", "x^2"]],
        ["| $|x|$ | $y$ |", ["|x|", "y"]],
        ["costs $5 where $x$ is", ["x"]],
    ])("finds them: %j", (text, formulas) => {
        expect(formulasIn(text)).toEqual(formulas);
    });

    it.each([
        "It costs $5 to $10, or US$5 and US$6, about $20-$30.",
        "Paid $$5, then $$10.",
        "Paid \\$5 and \\$6.",
        "Set $HOME/$USER or $HOME and $PATH.",
        "In code: `$a$`, ``a ` $b$`` and\n```js\nconst a = `$x$`;\n```",
        "A block still being written:\n~~~\n$a$ $b$",
        "$x\n\ny$ and $$x\n\ny$$ and $ x $",
    ])("leaves alone what is none: %j", (text) => {
        expect(formulasIn(text)).toEqual([]);
        expect(markFormulas(text).marked).toBe(text);
    });

    it("goes on after a code block, in a quote too", () => {
        expect(formulasIn("```\n$a$\n```\nthen $c$")).toEqual(["c"]);
        expect(formulasIn("> ~~~\n> $a$\n> ~~~\n> $b$")).toEqual(["b"]);
    });

    it("isn't slowed down by signs that are never closed", () => {
        const start = performance.now();

        expect(formulasIn("\\[a ".repeat(10_000))).toEqual([]);
        expect(performance.now() - start).toBeLessThan(3000);
    });

    it("gives code and addresses their text back, where Markdown finds some after all", () => {
        const {marked, formulas} = markFormulas("    $a$");
        const tree = {type: "root", children: [{type: "code", value: marked.trim()}, {type: "link", url: `https://example.com/${marked.trim()}`, children: []}]};

        placeFormulas(formulas)(tree);

        expect(tree.children[0].value).toBe("$a$");
        expect(tree.children[1].url).toBe("https://example.com/$a$");
    });
});
