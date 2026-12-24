/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {byClass} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const WIDTH = 1400;
const HEIGHT = 650;

// Where a chat box opens.
const PLACE = {left: "calc(100% - 600px)", top: "calc(210px)"};

const suite = openScribePal({viewport: {width: WIDTH, height: HEIGHT}, chatBox: {chatBoxPosition: PLACE}});

const edges = async () => suite.app.edges(await suite.app.node(byClass("chat-box")));

const savedPlace = async () => (await suite.app.box()).chatBoxPosition;

const clickHeader = (button: string) => suite.app.clickText(byClass("header-button"), button);

/** A click during which the mouse slips a little. */
const clickHeaderShakily = async (button: string) => {
    const [x, y] = await suite.app.centre(await suite.app.withText(byClass("header-button"), button));

    await suite.app.page.mouse.move(x, y);
    await suite.app.page.mouse.down();
    await suite.app.page.mouse.move(x + 2, y + 1);
    await suite.app.page.mouse.up();
};

const lines = (count: number) => Array.from({length: count}, (_, i) => `Line ${i + 1}.`).join("\n\n");

/** Takes the chat box by its header, left of the buttons, and returns where. */
const grabHeader = async (): Promise<[number, number]> => {
    const [x, y] = await suite.app.centre(await suite.app.node(byClass("chat-box-header")));

    await suite.app.page.mouse.move(x - 150, y);
    await suite.app.page.mouse.down();

    return [x - 150, y];
};

test("a chat box that grows past the window's bottom shows higher, and its saved place stays", async () => {
    const atFirst = await edges();

    expect(atFirst.bottom, "it fits when it opens").toBeLessThan(HEIGHT);

    suite.backend.replies.push(lines(30));
    await suite.app.send("write a long answer");
    await expect.poll(async () => (await edges()).bottom).toBe(HEIGHT);
    expect.soft((await edges()).right, "it doesn't move sideways").toBe(atFirst.right);
    expect.soft(await savedPlace()).toEqual(PLACE);
});

test("one that widens past the window's right side shows further left, and goes back", async () => {
    const {right} = await edges();

    await clickHeader("⇒");
    await expect.poll(async () => (await edges()).right).toBe(WIDTH);
    await clickHeader("⇐");
    await expect.poll(async () => (await edges()).right).toBe(right);
});

test("one kept minimized at the bottom opens inside the window and goes back there", async () => {
    await clickHeader("−");

    const [x] = await grabHeader();

    await suite.app.page.mouse.move(x, HEIGHT - 5, {steps: 5});
    await suite.app.page.mouse.up();

    const minimized = await edges();
    const minimizedTop = minimized.top;

    expect(minimized.bottom).toBe(HEIGHT);

    // Let go where it was, which is no change of place.
    const [grabbedX, grabbedY] = await grabHeader();

    await suite.app.page.mouse.move(grabbedX, grabbedY - 60, {steps: 3});
    await suite.app.page.mouse.move(grabbedX, grabbedY, {steps: 3});
    await suite.app.page.mouse.up();

    await clickHeader("□");
    await expect.poll(async () => (await edges()).top).toBeLessThan(minimizedTop - 100);
    expect.soft((await edges()).bottom, "open, it is inside").toBe(HEIGHT);

    await clickHeaderShakily("−");
    await expect.poll(edges, "minimized, back at the bottom").toEqual(minimized);
});

test("it follows a window that gets smaller, and back", async () => {
    const before = await edges();

    await suite.app.page.setViewportSize({width: 900, height: 400});
    await expect.poll(async () => (await edges()).bottom).toBe(400);
    expect.soft((await edges()).right).toBeLessThanOrEqual(900);

    await suite.app.page.setViewportSize({width: WIDTH, height: HEIGHT});
    await expect.poll(edges).toEqual(before);
});

test("dragged while a reply grows it, it stays under the pointer", async () => {
    await suite.app.openChatBox({chatBoxPosition: {left: "300px", top: "100px"}});

    suite.backend.replies.push({content: lines(4), thinking: "Thinking.", pauseMs: 3000});
    await suite.app.type("grow");
    await suite.app.page.keyboard.press("Enter");

    const [x, y] = await grabHeader();

    await suite.app.page.mouse.move(x + 200, y - 60, {steps: 5});

    const dragged = await edges();

    await expect.poll(async () => (await edges()).bottom, "the reply grows it").toBeGreaterThan(dragged.bottom);
    await expect.poll(async () => (await suite.app.log()).at(-1)?.text).toMatch(/Line 4\.$/);

    const grown = await edges();

    expect.soft({top: grown.top, right: grown.right}).toEqual({top: dragged.top, right: dragged.right});
    await suite.app.page.mouse.up();
    await expect.poll(savedPlace).toEqual({left: "500px", top: "40px"});
});

test("a place that version 1.10.0 saved wrongly is where a chat box opens", async () => {
    await suite.app.openChatBox({chatBoxPosition: {left: "600px", top: "NaNpx"}});

    const {top} = await edges();

    expect(top, "inside the window, not at the end of the page").toBeGreaterThan(100);
    expect(top).toBeLessThan(300);
});
