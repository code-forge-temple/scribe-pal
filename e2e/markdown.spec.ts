/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {and, attr, byClass, byTag, DomNode} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const COLUMNS = ["Trial", "Phase", "Condition", "Status", "Started", "Completion", "Enrolment", "Sponsor"];
const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
const TABLE = [row(COLUMNS), row(COLUMNS.map(() => "---")), row(COLUMNS.map((column) => `${column}-of-NCT05035095`))].join("\n");

const FORMATTED = "## Results\n\nOne **bold** word.  \nA new line.\n\n1. first\n2. second\n\n- [x] done\n- plain\n\n```\nline one\nline two\n```";

const suite = openScribePal({viewport: {width: 1400, height: 900}, chatBox: {
    chatBoxPosition: {left: "20px", top: "20px"},
    chatBoxChatLog: [
        {id: "m0", sender: "ScribePal", text: `ScribePal: ${FORMATTED}`},
        ...Array.from({length: 30}, (_, i) => ({id: `q${i}`, sender: "user", text: `question ${i}`})),
        {id: "m1", sender: "ScribePal", text: `ScribePal: See [the second page](/page2.html).\n\n${TABLE}`},
    ],
}});

const measure = (node: DomNode, property: "clientWidth" | "scrollLeft" | "scrollTop" | "scrollWidth") =>
    suite.app.call<number>(node, "function (property) { return this[property]; }", property);

const styleOf = (node: DomNode, property: string) =>
    suite.app.call<string>(node, "function (property) { return getComputedStyle(this)[property]; }", property);

test("a reply keeps its formatting, whatever the chat's style reset", async () => {
    const {app} = suite;

    expect.soft(Number(await styleOf(await app.withText(byTag("h2"), "Results"), "fontWeight"))).toBeGreaterThanOrEqual(600);
    expect.soft(Number(await styleOf(await app.withText(byTag("strong"), "bold"), "fontWeight"))).toBeGreaterThanOrEqual(600);

    const height = (node: DomNode) => app.call<number>(node, "function () { return this.getBoundingClientRect().height; }");
    const paragraph = await height(await app.withText(byTag("p"), /^One bold word/));
    const word = await height(await app.withText(byTag("strong"), "bold"));

    expect.soft(paragraph / word, "a forced line break makes one new line, not two").toBeLessThan(2.6);

    const second = await app.withText(byTag("li"), "second");

    expect.soft([await styleOf(second, "display"), await styleOf(second, "listStyleType")], "a numbered list has numbers").toEqual(["list-item", "decimal"]);
    expect.soft(await styleOf(await app.withText(byTag("li"), "plain"), "listStyleType"), "beside a checkbox, a plain item keeps its bullet").toBe("disc");

    const checkbox = await app.node(and(byTag("input"), (node) => attr(node, "type") === "checkbox"));
    const fence = await app.withText(byTag("code"), /line one/);

    expect.soft(await styleOf(checkbox, "appearance"), "a checkbox is drawn").toBe("auto");
    expect.soft(await styleOf(fence, "whiteSpace"), "a fence keeps its lines").toBe("pre-wrap");
});

test("a link opens in a new tab, and the page keeps its chat box", async () => {
    const {page, context} = suite.app;
    const opened = context.waitForEvent("page");

    await suite.app.click(await suite.app.withText(byTag("a"), "the second page"));

    const tab = await opened;

    expect.soft(tab.url()).toMatch(/\/page2\.html$/);
    expect.soft(page.url(), "the page stays").toMatch(/\/page\.html$/);
    await tab.close();
    await page.bringToFront();
});

test("a wide table scrolls sideways in its own box, and lets the wheel scroll the chat", async () => {
    const {page} = suite.app;
    const chatLog = await suite.app.node(byClass("chat-log"));
    const box = await suite.app.node(byClass("table-scroll"));

    expect.soft(await measure(box, "scrollWidth"), "the table is wider than its box").toBeGreaterThan(await measure(box, "clientWidth"));
    expect.soft(await measure(chatLog, "scrollWidth"), "the chat isn't").toBe(await measure(chatLog, "clientWidth"));

    const [x, y] = await suite.app.centre(box);

    await page.mouse.move(x, y);
    await page.mouse.wheel(120, 0);
    await expect.poll(() => measure(box, "scrollLeft"), "a sideways wheel scrolls the table").toBeGreaterThan(0);

    const top = await measure(chatLog, "scrollTop");

    await page.mouse.wheel(0, -200);
    await expect.poll(() => measure(chatLog, "scrollTop"), "a plain wheel over it scrolls the chat").toBeLessThan(top);
});
