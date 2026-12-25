/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {and, byClass, NodeTest} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const WIDTH = 1400;
const HEIGHT = 900;
const USUAL_WIDTH = 532;

const suite = openScribePal({viewport: {width: WIDTH, height: HEIGHT}, chatBox: {chatBoxPosition: {left: "500px", top: "200px"}}});

const place = async (part: NodeTest = byClass("chat-box")) => suite.app.call<{left: number; top: number; right: number; bottom: number}>(await suite.app.node(part), `function () {
    const {left, top, right, bottom} = this.getBoundingClientRect();
    return {left, top, right, bottom};
}`);

const height = async () => {
    const {top, bottom} = await place();

    return bottom - top;
};

const edge = (name: string) => suite.app.node(and(byClass("resize-edge"), byClass(name)));

/** Drags an edge or a corner by so much; returns the box while the button is still down. */
const drag = async (name: string, movedX: number, movedY: number) => {
    const {mouse} = suite.app.page;
    const [x, y] = await suite.app.centre(await edge(name));

    await mouse.move(x, y);
    await mouse.down();
    await mouse.move(x + movedX, y + movedY, {steps: 6});

    const held = await place();

    await mouse.up();

    return held;
};

const doubleClick = async (name: string) => suite.app.page.mouse.dblclick(...await suite.app.centre(await edge(name)));

const savedSize = async () => (await suite.app.box()).chatBoxSize;

test("a side edge moves alone, and the height goes on following the chat", async () => {
    const before = await place();

    expect(before.right - before.left).toBe(USUAL_WIDTH);
    expect.soft(await drag("left", -200, 40), "to the left").toEqual({...before, left: 300});
    expect.soft(await drag("right", 100, 0), "to the right").toEqual({...before, left: 300, right: before.right + 100});
    await expect.poll(savedSize).toEqual({width: USUAL_WIDTH + 300});
    expect.soft((await suite.app.box()).chatBoxPosition).toEqual({left: "300px", top: "200px"});

    suite.backend.replies.push("One.\n\nTwo.\n\nThree.");
    await suite.app.send("hello");
    await expect.poll(async () => (await place()).bottom, "it grows").toBeGreaterThan(before.bottom + 100);
});

test("no edge leaves the window, and the box doesn't get narrower than its tools", async () => {
    const before = await place();

    expect.soft((await drag("right", 900, 0)).right).toBe(WIDTH);
    expect.soft((await drag("right", -15, 0)).right, "it sticks there").toBe(WIDTH);
    expect.soft((await drag("left", -600, 0)).left).toBe(0);

    const narrow = await drag("left", 1300, 0);

    expect.soft(narrow, "the right edge stays").toEqual({...before, left: WIDTH - 460, right: WIDTH});
    expect.soft((await drag("bottom", 0, 900)).bottom).toBe(HEIGHT);
    expect.soft((await drag("top", 0, -900)).top).toBe(0);
});

test("a chosen height stays while the conversation grows, and the messages fill it", async () => {
    await drag("top-left", -140, 300);

    const chosen = await place();

    expect.soft(chosen).toEqual({left: WIDTH - 600, top: 300, right: WIDTH, bottom: HEIGHT});
    suite.backend.replies.push(Array.from({length: 40}, (_, i) => `Line ${i + 1}.`).join("\n\n"));
    await suite.app.send("write a long answer");
    expect.soft(await place()).toEqual(chosen);
    expect.soft((await place(byClass("chat-input-container"))).bottom, "the message field is at its bottom").toBe(chosen.bottom - 11);

    await drag("bottom", 0, -500);
    expect.soft(await height(), "room for a conversation").toBe(400);

    const toEnd = async () => suite.app.call<number>(await suite.app.node(byClass("chat-log")), "function () { return this.scrollHeight - this.clientHeight - this.scrollTop; }");

    await expect.poll(toEnd, "its end stays in view").toBeLessThan(2);
});

test("minimized it's only its header, and it opens as large as it was, after a reload too", async () => {
    const before = await place();

    await suite.app.clickText(byClass("header-button"), "−");
    await expect.poll(height).toBeLessThan(70);
    expect.soft(await suite.app.nodes(byClass("resize-edge")), "no edges to drag").toHaveLength(0);

    await suite.app.clickText(byClass("header-button"), "□");
    await expect.poll(place).toEqual(before);

    await suite.app.reload();
    await expect.poll(place).toEqual(before);
});

test("a click on an edge changes nothing, and a double-click goes back to the usual size", async () => {
    const before = await place();
    const size = await savedSize();

    await suite.app.click(await edge("left"));
    expect.soft(await place()).toEqual(before);
    expect.soft(await savedSize()).toEqual(size);

    await doubleClick("left");
    await expect.poll(place, "the right edge stays").toEqual({...before, left: before.right - USUAL_WIDTH});

    await doubleClick("bottom-right");
    await expect.poll(async () => (await place()).bottom, "the height follows the chat again").toBe(HEIGHT);
    await expect.poll(savedSize).toEqual({});
});

test("a box wider and higher than the window fits in it", async () => {
    await suite.app.openChatBox({chatBoxPosition: {left: "100px", top: "50px"}, chatBoxSize: {width: 1000, height: 700}});
    await expect.poll(place).toEqual({left: 100, top: 50, right: 1100, bottom: 750});

    await suite.app.page.setViewportSize({width: 420, height: 380});
    await expect.poll(place).toEqual({left: 0, top: 0, right: 420, bottom: 380});

    await suite.app.page.setViewportSize({width: WIDTH, height: HEIGHT});
    await expect.poll(place).toEqual({left: 100, top: 50, right: 1100, bottom: 750});
});

test("an empty chat box made higher keeps its tools and message field at the bottom", async () => {
    await suite.app.openChatBox({chatBoxPosition: {left: "500px", top: "100px"}});

    const {top, bottom} = await place();
    const higher = await drag("bottom", 0, 60);

    expect.soft(higher.bottom, "it follows the pointer from the start").toBe(bottom + 60);
    expect.soft((await place(byClass("chat-box-header"))).top).toBe(top + 11);
    expect.soft((await place(byClass("chat-input-container"))).bottom).toBe(bottom + 60 - 11);

    suite.backend.replies.push(Array.from({length: 40}, (_, i) => `Line ${i + 1}.`).join("\n\n"));
    await suite.app.send("a conversation");
    await expect.poll(height, "it has the room it needs").toBe(400);
});

test("on a page without a doctype, the window's edges are the same", async () => {
    suite.backend.page = "<title>Old page</title><body><div style='height: 4000px'>Taller than the window</div></body>";
    await suite.app.openChatBox({chatBoxPosition: {left: "500px", top: "100px"}});

    const {top} = await place();
    const lowest = await drag("bottom", 0, HEIGHT);

    expect.soft({top: lowest.top, bottom: lowest.bottom}).toEqual({top, bottom: HEIGHT});

    await drag("bottom", 0, -500);

    const [x, y] = await suite.app.centre(await suite.app.node(byClass("chat-box-header")));
    const {bottom} = await place();

    await suite.app.page.mouse.move(x - 150, y);
    await suite.app.page.mouse.down();
    await suite.app.page.mouse.move(x - 150, y + HEIGHT - bottom - 10, {steps: 6});
    await suite.app.page.mouse.up();
    expect.soft((await place()).bottom, "dragged by its header, it sticks to the window's bottom").toBe(HEIGHT);
});
