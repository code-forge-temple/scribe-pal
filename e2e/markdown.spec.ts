/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {byClass, byTag, DomNode} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const COLUMNS = ["Trial", "Phase", "Condition", "Status", "Started", "Completion", "Enrolment", "Sponsor"];
const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
const TABLE = [row(COLUMNS), row(COLUMNS.map(() => "---")), row(COLUMNS.map((column) => `${column}-of-NCT05035095`))].join("\n");

const suite = openScribePal({viewport: {width: 1400, height: 900}, chatBox: {
    chatBoxPosition: {left: "20px", top: "20px"},
    chatBoxChatLog: [
        ...Array.from({length: 30}, (_, i) => ({id: `q${i}`, sender: "user", text: `question ${i}`})),
        {id: "m1", sender: "ScribePal", text: `ScribePal: See [the second page](/page2.html).\n\n${TABLE}`},
    ],
}});

const measure = (node: DomNode, property: "clientWidth" | "scrollLeft" | "scrollTop" | "scrollWidth") =>
    suite.app.call<number>(node, "function (property) { return this[property]; }", property);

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
