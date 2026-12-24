/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {byClass, DomNode} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const WIDE = Array.from({length: 40}, (_, i) => `x_{${i}}`).join(" + ");

const suite = openScribePal({viewport: {width: 1400, height: 900}, chatBox: {chatBoxChatLog: [{
    id: "m1",
    sender: "ScribePal",
    text: `ScribePal: Half of it, $\\frac{1}{2}$, costs $5.\n\n$$\\begin{pmatrix} ${WIDE} \\end{pmatrix}$$\n\nDone.`,
}]}});

const math = async () => (await suite.app.nodes((node) => node.nodeName.toLowerCase() === "math"));

const size = (node: DomNode) => suite.app.call<{width: number; height: number}>(node, `function () {
    const {width, height} = this.getBoundingClientRect();
    return {width, height};
}`);

test("a reply's formulas are drawn by the browser, in the chat's own style reset", async () => {
    const [half] = await math();
    const [one, two] = await suite.app.call<number[]>(half, "function () { return [...this.querySelectorAll('mn')].map((number) => number.getBoundingClientRect().top); }");

    expect.soft(await math()).toHaveLength(2);
    expect.soft(two, "a fraction's parts are one above the other").toBeGreaterThan(one + 5);
    expect.soft(await suite.app.texts(byClass("chat-message"))).toEqual([expect.stringContaining("costs $5.")]);
});

test("a formula wider than the chat scrolls, and the chat keeps its width", async () => {
    const formula = await suite.app.node((node) => node.attributes?.includes("formula display") === true);
    const [scrollWidth, clientWidth, scrollHeight, clientHeight] = await suite.app.call<number[]>(
        formula,
        "function () { return [this.scrollWidth, this.clientWidth, this.scrollHeight, this.clientHeight]; }"
    );

    expect.soft(scrollWidth).toBeGreaterThan(clientWidth);
    expect.soft(scrollHeight, "but not up and down").toBeLessThanOrEqual(clientHeight + 1);
    expect.soft((await size(await suite.app.node(byClass("chat-box")))).width).toBe(532);
});
