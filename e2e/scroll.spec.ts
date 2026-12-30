/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {byClass, DomNode} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const suite = openScribePal({viewport: {width: 1400, height: 900}, chatBox: {
    chatBoxChatLog: Array.from({length: 40}, (_, i) => (i % 2
        ? {id: `m${i}`, sender: "ScribePal", text: `ScribePal: reply ${i}, long enough to take a line or two in the chat.`}
        : {id: `m${i}`, sender: "user", text: `question ${i}`})),
}}, (backend) => {
    backend.page = "<!doctype html><title>Tall</title><body style='margin:0'><div style='height:5000px;background:linear-gradient(#eee,#999)'>Tall page</div></body>";
});

const wheelAt = async ([x, y]: [number, number], deltaY: number, times = 1) => {
    await suite.app.page.mouse.move(x, y);

    for (let i = 0; i < times; i++) {
        await suite.app.page.mouse.wheel(0, deltaY);
        await suite.app.page.waitForTimeout(60);
    }

    await suite.app.page.waitForTimeout(400);
};

const scrollTopOf = (node: DomNode) => suite.app.call<number>(node, "function () { return this.scrollTop; }");

const pageScroll = () => suite.app.page.evaluate(() => window.scrollY);

test("the wheel over the chat scrolls the chat, never the page", async () => {
    const chatLog = await suite.app.node(byClass("chat-log"));
    const point = await suite.app.centre(chatLog);

    // The log scrolls to its end once more 200 ms after it appears, which can be only now on a busy computer.
    await suite.app.page.waitForTimeout(400);
    await wheelAt(point, -5000, 3);

    const top = await scrollTopOf(chatLog);

    await wheelAt(point, 200);
    expect.soft(await scrollTopOf(chatLog), "the chat scrolls").toBeGreaterThan(top);
    expect.soft(await pageScroll(), "the page doesn't, while the chat can").toBe(0);

    await wheelAt(point, 2000, 8);
    expect.soft(await pageScroll(), "at the chat's end, more turns leave the page where it is").toBe(0);
});

test("a scroll up while a reply is written stays, and the button at the end follows it again", async () => {
    const {app, backend} = suite;
    const chatLog = await app.node(byClass("chat-log"));
    const toEnd = () => app.call<number>(chatLog, "function () { return this.scrollHeight - this.clientHeight - this.scrollTop; }");

    backend.replies.push({content: "One more line of the reply.\n\n".repeat(25), wordMs: 40});
    await app.type("write a lot");
    await app.page.keyboard.press("Enter");
    await app.page.mouse.move(...await app.centre(chatLog));

    // Several times: whether the chat jumped back depended on the moment.
    for (let turn = 1; turn <= 5; turn++) {
        await app.click(await app.node(byClass("scroll-to-end")));
        await expect.poll(toEnd, "it follows the reply").toBeLessThan(60);
        await app.page.mouse.move(...await app.centre(chatLog));
        await app.page.mouse.wheel(0, -300);
        await app.page.waitForTimeout(400);
        expect.soft(await toEnd(), `turn ${turn}`).toBeGreaterThan(200);
    }

    await expect.poll(() => app.inputDisabled(), "the reply ends").toBe(false);
});

test("the wheel over a code block scrolls the chat too", async () => {
    const code = `\`\`\`js\n${"let x = 1;\n".repeat(80)}\`\`\``;

    await suite.app.openChatBox({chatBoxChatLog: [{id: "a", sender: "ScribePal", text: `ScribePal: Here it is.\n\n${code}`}]});

    const chatLog = await suite.app.node(byClass("chat-log"));
    const toEnd = await scrollTopOf(chatLog);

    // At the chat's end, its middle is code.
    await wheelAt(await suite.app.centre(chatLog), -200);
    expect.soft(await scrollTopOf(chatLog)).toBe(toEnd - 200);
});

test("the wheel over the header leaves the page", async () => {
    await wheelAt(await suite.app.centre(await suite.app.node(byClass("chat-box-header"))), 600, 3);
    expect(await pageScroll()).toBe(0);
});

test("the wheel over the files viewer scrolls the image, never the page", async () => {
    const tall = await suite.app.page.evaluate(() => {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d")!;
        const gradient = context.createLinearGradient(0, 0, 0, 1400);

        canvas.width = 1400;
        canvas.height = 1400;
        gradient.addColorStop(0, "#36c");
        gradient.addColorStop(1, "#c63");
        context.fillStyle = gradient;
        context.fillRect(0, 0, 1400, 1400);

        return canvas.toDataURL("image/png").split(",")[1];
    });

    await suite.app.attach([suite.writeFile("tall.png", Buffer.from(tall, "base64"))]);
    await suite.app.clickTag("@attached-files");

    const preview = await suite.app.node(byClass("file-preview"));
    const point = await suite.app.centre(preview);

    await expect.poll(async () => (await suite.app.nodes(byClass("file-preview-loading"))).length, "the image shows").toBe(0);
    await wheelAt(point, 150);
    expect.soft(await scrollTopOf(preview), "the viewer scrolls the image").toBeGreaterThan(0);

    await wheelAt(point, 2000, 8);
    expect.soft(await pageScroll(), "at the image's bottom, more turns leave the page where it is").toBe(0);
});

test("beside the chat box, the page scrolls as usual", async () => {
    await suite.app.page.keyboard.press("Escape");
    await wheelAt([200, 450], 400, 2);
    expect(await pageScroll()).toBeGreaterThan(0);
});
