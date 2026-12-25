/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {and, attr, byClass, byTag, DomNode, findAll} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const WEEK = {title: "Temperature", labels: ["Mon", "Tue", "Wed"], datasets: [{label: "London", data: [8, 9.5, 11]}, {label: "Tokyo", data: [12, 13, 12.5]}]};

const chartBlock = (data: unknown) => `\n\n\`\`\`chart\n${JSON.stringify(data)}\n\`\`\`\n\n`;

const suite = openScribePal({viewport: {width: 1400, height: 1000}, agenticSignal: true}, (backend) => {
    backend.jobResult = "8, 9.5, 11";
});

const canvas = () => suite.app.node(byTag("canvas"));

type Color = [number, number, number];

const TOKYO: Color = [223, 128, 32];
const VALUES_BOX: Color = [0, 0, 0];

/** How many of the chart's pixels have about this color. Not the picture itself: its smoothed edges differ from one drawing to the next. */
const pixelsOf = async (color: Color) => suite.app.call<number>(await canvas(), `function (color) {
    const {data} = this.getContext("2d").getImageData(0, 0, this.width, this.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 150 && color.every((part, at) => Math.abs(data[i + at] - part) < 25)) count++;
    }
    return count;
}`, color);

const place = (node: DomNode) => suite.app.call<{top: number; bottom: number; width: number; height: number}>(node, `function () {
    const {top, bottom, width, height} = this.getBoundingClientRect();
    return {top, bottom, width, height};
}`);

test("the model knows it can draw, in a command's reply too, and a block it writes becomes a chart", async () => {
    suite.backend.replies.push(`Here it is:${chartBlock(WEEK)}Tokyo is warmer.`);
    await suite.app.send("chart this: London 8, 9.5, 11; Tokyo 12, 13, 12.5");

    const painted = await suite.app.call<number>(await canvas(), `function () {
        return this.getContext("2d").getImageData(0, 0, this.width, this.height).data.filter(Boolean).length;
    }`);

    expect.soft(suite.backend.lastChat.messages[0].content).toContain("write a ```chart block");
    expect.soft(painted, "something is drawn").toBeGreaterThan(1000);
    expect.soft(await suite.app.texts(byClass("card-title"))).toEqual(["Temperature"]);

    await suite.app.send("/research the weather");
    expect.soft(suite.backend.lastChat.messages[0].content).toContain("write a ```chart block");
});

test("pointing at a chart shows its values, and a line's name hides it", async () => {
    const [x, y] = await suite.app.centre(await canvas());

    expect(await pixelsOf(VALUES_BOX)).toBe(0);
    expect(await pixelsOf(TOKYO)).toBeGreaterThan(100);

    await suite.app.page.mouse.move(x, y, {steps: 3});
    await expect.poll(() => pixelsOf(VALUES_BOX), "the values show").toBeGreaterThan(1000);

    await suite.app.page.mouse.move(5, 5);
    await expect.poll(() => pixelsOf(VALUES_BOX), "and go again").toBe(0);

    await suite.app.clickText(byTag("button"), "Tokyo");
    await expect.poll(() => pixelsOf(TOKYO)).toBe(0);

    await suite.app.clickText(byTag("button"), "Tokyo");
    await expect.poll(() => pixelsOf(TOKYO), "a second click shows it again").toBeGreaterThan(100);
});

test("a chart widens with the chat box", async () => {
    const {width} = await place(await canvas());

    const [x, y] = await suite.app.centre(await suite.app.node(and(byClass("resize-edge"), byClass("left"))));

    await suite.app.page.mouse.move(x, y);
    await suite.app.page.mouse.down();
    await suite.app.page.mouse.move(x - 268, y, {steps: 5});
    await suite.app.page.mouse.up();
    await expect.poll(async () => (await place(await canvas())).width).toBeGreaterThan(width + 200);
});

test("a chart opens large in a dialog, with the same line hidden, and gives way to another dialog", async () => {
    const dialog = async () => (await suite.app.nodes(byClass("large-card-modal"))).length;
    const small = await place(await canvas());

    await suite.app.clickText(byTag("button"), "Tokyo");
    await suite.app.click(await suite.app.node(byClass("card-enlarge")));
    await expect.poll(dialog).toBe(1);

    const large = await suite.app.node(byClass("large-card-modal"));
    const [area] = findAll(large, byTag("canvas"));

    await expect.poll(async () => (await place(area)).width).toBeGreaterThan(small.width + 200);
    expect.soft((await place(area)).height, "60% of the window's height").toBe(600);
    expect.soft((await place(large)).bottom, "inside the window").toBeLessThanOrEqual(1000);
    expect.soft(findAll(large, (node) => attr(node, "aria-pressed") === "false")).toHaveLength(1);
    expect.soft(findAll(large, byClass("card-enlarge"))).toHaveLength(0);

    await suite.app.clickButton("Close");
    await expect.poll(dialog).toBe(0);

    await suite.app.click(await suite.app.node(byClass("card-enlarge")));
    await expect.poll(dialog).toBe(1);
    await suite.app.click(await suite.app.node(byClass("settings-model")));
    await expect.poll(dialog, "one dialog at a time").toBe(0);
    await suite.app.clickButton("Cancel");
    await suite.app.clickText(byTag("button"), "Tokyo");
});

test("a command's result draws its chart under the reply, and the model is told so instead of how to draw", async () => {
    const before = (await suite.app.nodes(byTag("canvas"))).length;
    const card = {card: "chart", data: {title: "TSLA", labels: ["Mon", "Tue"], datasets: [{label: "Close", data: [230.5, 228.1]}]}};

    suite.backend.jobResult = ["The price fell.", card];
    suite.backend.replies.push("It fell by 2.4.");
    await suite.app.send("/research the price of TSLA");

    const {messages} = suite.backend.lastChat;

    expect.soft(await suite.app.nodes(byTag("canvas"))).toHaveLength(before + 1);
    expect.soft((await suite.app.texts(byClass("card-title"))).at(-1)).toBe("TSLA");
    expect.soft(messages[0].content).not.toContain("write a ```chart block");
    expect.soft(messages.at(-1)?.content).toMatch(/The price fell\.\n\nThe user already sees these numbers as a chart/);
    expect.soft(messages.at(-1)?.content).toContain(`\`\`\`json\n${JSON.stringify(card)}`);
    expect.soft(JSON.stringify(await suite.app.log()), "the note stays out of the chat").not.toContain("already sees these numbers");

    await suite.app.reload();
    await expect.poll(async () => (await suite.app.nodes(byTag("canvas"))).length, "after a reload too").toBe(before + 1);
});

test("another chart opened while one is open large starts with all its lines", async () => {
    const shown = async () => {
        const [dialog] = await suite.app.nodes(byClass("large-card-modal"));

        return [await suite.app.textOf(findAll(dialog, byClass("card-title"))[0]), findAll(dialog, (node) => attr(node, "aria-pressed") === "false").length];
    };
    const [first, second] = await suite.app.nodes(byClass("card-enlarge"));

    await suite.app.clickText(byTag("button"), "London");
    await suite.app.click(first);
    await expect.poll(shown).toEqual(["Temperature", 1]);

    // By a script: the dialog can cover the other chart's button.
    await suite.app.call(second, "function () { this.click(); }");
    await expect.poll(shown).toEqual(["TSLA", 0]);
    await suite.app.clickButton("Close");
});

test("a block that is no chart shows as code, under a note that isn't covered by it", async () => {
    suite.backend.replies.push(`Broken:${chartBlock({labels: [1, 2], datasets: "none"})}`);
    await suite.app.send("and now?");

    const note = await place(await suite.app.node(byClass("card-note")));
    const code = await place((await suite.app.nodes(byTag("pre"))).at(-1)!);

    expect.soft(await suite.app.texts(byClass("card-note"))).toEqual([expect.stringContaining("This chart can't be drawn")]);
    expect.soft(code.top).toBeGreaterThanOrEqual(note.bottom);
});
