/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {TOKYO, WORLD} from "../src/tab/components/ChatBox/cards/earthquake/earthquakes.testData";
import {and, attr, byClass, DomNode, findAll} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const suite = openScribePal({viewport: {width: 1400, height: 1000}, agenticSignal: true, chatBox: {chatBoxPosition: {left: "300px", top: "20px"}}});

const show = async (data: unknown) => {
    suite.backend.jobResult = {card: "earthquake", data};
    suite.backend.replies.push("Here they are.");
    await suite.app.send("/research earthquakes");
};

const place = (node: DomNode) => suite.app.call<{left: number; top: number; right: number; bottom: number}>(node, `function () {
    const {left, top, right, bottom} = this.getBoundingClientRect();
    return {left, top, right, bottom};
}`);

const lastMap = async () => (await suite.app.nodes(byClass("world-map"))).at(-1)!;

const landOf = async (map: DomNode) => attr(findAll(map, byClass("world-map-land"))[0], "d") ?? "";

const drawnWidth = async () => Number(attr(await lastMap(), "viewbox")?.split(" ")[2] ?? attr(await lastMap(), "viewBox")?.split(" ")[2]);

test("a command's earthquakes are drawn on a map of the world, and the model reads a summary", async () => {
    await show(WORLD);
    await expect.poll(async () => (await landOf(await lastMap())).length, "the land's outline is there").toBeGreaterThan(10_000);

    const map = await lastMap();
    const box = await place(map);
    const marks = await Promise.all(findAll(map, byClass("quake-mark")).map(place));

    expect.soft(marks).toHaveLength(3);

    for (const mark of marks) {
        expect.soft(mark.left).toBeGreaterThan(box.left);
        expect.soft(mark.right).toBeLessThan(box.right);
    }

    // By strength: Alaska and Fiji are in the map's middle, on either side of the 180° line, and Mexico is to the east.
    expect.soft(marks[2].left).toBeGreaterThan(marks[0].left + 50);
    expect.soft(marks[2].left).toBeGreaterThan(marks[1].left + 50);
    expect.soft(suite.backend.lastChat.messages.at(-1)?.content).toMatch(/The user already sees these earthquakes on a map[^\n]+\n\n3 earthquakes of M4\.5\+ worldwide/);
    expect.soft(suite.backend.lastChat.messages.at(-1)?.content).not.toContain("\"lat\"");
});

test("those near a place are on a map of the circle searched, drawn anew for a wider box", async () => {
    await show(TOKYO);

    const map = await lastMap();
    const box = await place(map);
    const area = await place(findAll(map, byClass("quake-area"))[0]);

    expect.soft(area.left, "the whole circle").toBeGreaterThan(box.left);
    expect.soft(area.top).toBeGreaterThan(box.top);
    expect.soft(area.bottom).toBeLessThan(box.bottom);

    const before = await drawnWidth();
    const [x, y] = await suite.app.centre(await suite.app.node(and(byClass("resize-edge"), byClass("right"))));

    await suite.app.page.mouse.move(x, y);
    await suite.app.page.mouse.down();
    await suite.app.page.mouse.move(x + 200, y, {steps: 5});
    await suite.app.page.mouse.up();
    await expect.poll(drawnWidth, "a px of the map stays a px").toBe(before + 200);
});

test("they open large, as high as fits", async () => {
    await suite.app.click((await suite.app.nodes(byClass("card-enlarge"))).at(-1)!);
    await expect.poll(async () => (await suite.app.nodes(byClass("large-card-modal"))).length).toBe(1);

    const dialog = await suite.app.node(byClass("large-card-modal"));
    const box = await place(findAll(dialog, byClass("world-map"))[0]);

    expect.soft(box.bottom - box.top).toBe(600);
    expect.soft((await place(dialog)).bottom).toBeLessThanOrEqual(1000);
    expect.soft(findAll(dialog, byClass("quake-mark"))).toHaveLength(TOKYO.quakes.length);
    await suite.app.clickButton("Close");
});
