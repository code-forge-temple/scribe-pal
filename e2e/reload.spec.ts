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
    expect.soft(await app.nodes((node) => (attr(node, "class") ?? "").split(" ").includes("spinner")), "no spinner").toHaveLength(0);
    expect.soft(await app.inputDisabled(), "a new message can be sent").toBe(false);

    await app.click(await app.node(byClass("resend-message")));
    await expect.poll(async () => (await app.log()).map(({text}) => text)).toEqual(["a slow question", "the answer"]);
});
