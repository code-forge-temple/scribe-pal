/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {attr, byClass, byTag, findAll} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const suite = openScribePal({viewport: {width: 1400, height: 900}, chatBox: {
    chatBoxPosition: {left: "20px", top: "20px"},
    chatBoxChatLog: [{
        id: "m1",
        sender: "ScribePal",
        text: "ScribePal: Run `ask()` here:\n\n```javascript\nconst answer = 42; // the answer\nfunction ask (q) { return answer; }\n```",
    }],
}});

test("a reply's code block is highlighted in the one-dark style", async () => {
    const wrapper = await suite.app.node(byClass("code-wrapper"));
    const coloured = findAll(wrapper, (node) => node.nodeName === "SPAN" && /color/.test(attr(node, "style") ?? ""));
    const [pre] = findAll(wrapper, byTag("pre"));

    expect(coloured.length).toBeGreaterThanOrEqual(5);
    expect(attr(pre, "style")).toMatch(/background: rgb\(40, 44, 52\)|#282c34/i);
});

test("inline code carries no attribute from the Markdown tree", async () => {
    const inline = await suite.app.withText(byTag("code"), "ask()");

    expect(inline.attributes ?? []).not.toContain("node");
});
