/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {LONDON_NEW_YORK, SINGAPORE_NEW_YORK} from "../src/tab/components/ChatBox/cards/flight/flights.testData";
import {byClass, DomNode, findAll, NodeTest} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const suite = openScribePal({viewport: {width: 1400, height: 1000}, agenticSignal: true, chatBox: {chatBoxPosition: {left: "300px", top: "20px"}}});

type Place = {left: number; top: number; right: number; bottom: number};

const place = (node: DomNode) => suite.app.call<Place>(node, `function () {
    const {left, top, right, bottom} = this.getBoundingClientRect();
    return {left, top, right, bottom};
}`);

const show = async (data: unknown) => {
    suite.backend.jobResult = {card: "flight", data};
    suite.backend.replies.push("On its way.");
    await suite.app.send("/research a flight");
};

const lastCard = async () => (await suite.app.nodes(byClass("flight-card"))).at(-1)!;

const placeOf = async (part: NodeTest) => place(findAll(await lastCard(), part)[0]);

test("a command's flight is on a map with its plane, and the model reads a summary", async () => {
    await show(LONDON_NEW_YORK);
    await expect.poll(async () => suite.app.call<number>(findAll(await lastCard(), byClass("world-map-land"))[0], "function () { return this.getAttribute('d').length; }"))
        .toBeGreaterThan(5000);

    const map = await placeOf(byClass("world-map"));
    const [newYork, london] = (await Promise.all(findAll(findAll(await lastCard(), byClass("map-place"))[0], (node) => node.nodeName === "circle").map(place)))
        .sort((a, b) => a.left - b.left);
    const plane = await placeOf(byClass("flight-plane"));

    expect.soft(newYork.left, "both airports on it").toBeGreaterThan(map.left);
    expect.soft(london.right).toBeLessThan(map.right);
    expect.soft(plane.left, "the plane between them").toBeGreaterThan(newYork.right);
    expect.soft(plane.right).toBeLessThan(london.left);
    expect.soft(map.bottom - map.top).toBe(240);
    expect.soft(suite.backend.lastChat.messages.at(-1)?.content).toMatch(/The user already sees this flight on a map[^\n]+\n\nFlight BA117 \(British Airways/);
    expect.soft(suite.backend.lastChat.messages.at(-1)?.content).not.toContain("takeoffAt");
});

test("one over the Pacific is in one piece across the 180° line", async () => {
    await show(SINGAPORE_NEW_YORK);
    await expect.poll(async () => (await suite.app.nodes(byClass("flight-card"))).length).toBe(2);

    const map = await placeOf(byClass("world-map"));
    const flown = await placeOf(byClass("flight-flown"));
    const plane = await placeOf(byClass("flight-plane"));

    expect.soft(flown.left, "from Singapore, on the west").toBeLessThan(map.left + 100);
    expect.soft(flown.left).toBeGreaterThan(map.left);
    expect.soft(Math.abs(flown.right - (plane.left + plane.right) / 2), "to the plane, and no further").toBeLessThan(4);
});

test("it opens large", async () => {
    await suite.app.click((await suite.app.nodes(byClass("card-enlarge"))).at(-1)!);
    await expect.poll(async () => (await suite.app.nodes(byClass("large-card-modal"))).length).toBe(1);

    const {top, bottom} = await place(findAll(await suite.app.node(byClass("large-card-modal")), byClass("world-map"))[0]);

    expect.soft(bottom - top).toBe(600);
    await suite.app.clickButton("Close");
});
