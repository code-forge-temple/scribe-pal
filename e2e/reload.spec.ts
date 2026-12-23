/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {attr, byClass} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const suite = openScribePal();

test("a reply the page's reload cut off says so, and re-sending gets the answer", async () => {
    const {app, backend} = suite;

    backend.replies.push({content: "too late", thinking: "Hmm.", pauseMs: 5000}, "the answer");
    await app.type("a slow question");
    await app.page.keyboard.press("Enter");
    await expect.poll(async () => (await app.log()).at(-1)?.loading, "the reply is on its way").toBe(true);
    await app.page.reload();

    await expect.poll(async () => (await app.log()).at(-1)?.text).toMatch(/This reply was cut off/);
    await expect.poll(() => backend.stoppedReplies, "Ollama stops writing it").toBe(1);
    expect.soft(await app.nodes((node) => (attr(node, "class") ?? "").split(" ").includes("spinner")), "no spinner").toHaveLength(0);
    expect.soft(await app.inputDisabled(), "a new message can be sent").toBe(false);

    await app.click(await app.node(byClass("resend-message")));
    await expect.poll(async () => (await app.log()).map(({text}) => text)).toEqual(["a slow question", "the answer"]);
});

test("a reply Ollama hasn't begun, its model still loading, stops too when its message is deleted", async () => {
    const {app, backend} = suite;

    backend.nextReplyDelayMs = 6000;
    await app.type("another one");
    await app.page.keyboard.press("Enter");
    await expect.poll(() => backend.lastChat.messages.at(-1)?.content).toContain("another one");
    await app.click(await app.node(byClass("delete-message"), "last"));

    await expect.poll(() => backend.stoppedReplies).toBe(2);
    await expect.poll(async () => (await app.log()).map(({text}) => text), "no error in its place").toEqual(["a slow question", "the answer", "another one"]);
});

test("closing the chat box stops its reply", async () => {
    const {app, backend} = suite;

    backend.replies.push({content: "never read", thinking: "Hmm.", pauseMs: 6000});
    await app.type("the last one");
    await app.page.keyboard.press("Enter");
    await expect.poll(() => backend.lastChat.messages.at(-1)?.content).toContain("the last one");
    await app.click(await app.node(byClass("header-button"), "last"));

    await expect.poll(() => backend.stoppedReplies).toBe(3);
});
