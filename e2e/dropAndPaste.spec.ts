/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import fs from "node:fs";
import {expect, test} from "@playwright/test";
import {and, attr, byClass, byTag, DomNode, findAll} from "./support/shadowDom";
import {openScribePal, PNG_BASE64} from "./support/suite";

const DRAG_EVENTS = ["dragenter", "dragover", "dragleave", "drop"];

// A page with a drop zone of its own, which also takes pasted files.
const PAGE = `<!doctype html><title>Upload</title><body><h1>Drop files here</h1><script>
window.heard = [];
for (const type of ${JSON.stringify([...DRAG_EVENTS, "paste"])}) document.addEventListener(type, (event) => { event.preventDefault(); window.heard.push(type); });
</script></body>`;

const ON_THE_PAGE: [number, number] = [100, 500];

const suite = openScribePal({viewport: {width: 1400, height: 900}}, (backend) => {
    backend.page = PAGE;
});

const heardByPage = () => suite.app.page.evaluate(() => (window as unknown as {heard: string[]}).heard.splice(0));

const input = () => suite.app.node(and(byTag("textarea"), (node) => attr(node, "name") === "message"));

const chatBox = () => suite.app.node(byClass("chat-box"));

const outline = async () => suite.app.call<string>(await chatBox(), "function () { return getComputedStyle(this).outlineStyle; }");

const isMarked = async () => (await outline()) === "dashed";

const attachedNames = async () => (await suite.app.pending()).map((file) => file.name);

const lastText = async () => (await suite.app.log()).at(-1)?.text;

const paste = async (node: DomNode, text: string, imageBase64: string) => suite.app.call(node, `function (text, base64) {
    const clipboardData = new DataTransfer();
    if (text) clipboardData.setData("text/plain", text);
    clipboardData.items.add(new File([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], "image.png", {type: "image/png"}));
    this.dispatchEvent(new ClipboardEvent("paste", {clipboardData, bubbles: true, cancelable: true, composed: true}));
}`, text, imageBase64);

test("files dragged over the chat box mark it, and the page's drop zone hears nothing", async () => {
    const files = [suite.file("notes.md")];

    await suite.app.drag("dragEnter", ON_THE_PAGE, files);
    await suite.app.drag("dragOver", ON_THE_PAGE, files);
    expect.soft(await heardByPage(), "over the page, its own drop zone does").toEqual(["dragenter", "dragover"]);
    expect.soft(await isMarked()).toBe(false);

    await suite.app.drag("dragOver", await suite.app.centre(await input()), files);
    expect.soft(await isMarked(), "marked").toBe(true);
    expect.soft(await heardByPage(), "the page hears only that they left it").toEqual(["dragleave"]);

    await suite.app.drag("dragOver", await suite.app.centre(await suite.app.node(byClass("chat-box-header"))), files);
    expect.soft(await isMarked(), "still marked over another part of it").toBe(true);
    expect.soft(await heardByPage()).toEqual([]);

    await suite.app.drag("dragOver", ON_THE_PAGE, files);
    expect.soft(await isMarked(), "no longer, once they leave it").toBe(false);

    await suite.app.drag("drop", ON_THE_PAGE, files);
    expect.soft(await heardByPage(), "dropped on the page, they are the page's").toEqual(["dragenter", "dragover", "drop"]);
    expect.soft(await attachedNames()).toEqual([]);
});

test("a dark chat box stays dark while files are dragged over it, and after", async () => {
    const isDark = async () => (attr(await chatBox(), "class") ?? "").includes("dark-theme");

    await suite.app.setStorage({activeTheme: "dark"});
    await suite.app.openChatBox();
    await expect.poll(isDark).toBe(true);

    const files = [suite.file("notes.md")];
    const header = await suite.app.centre(await suite.app.node(byClass("chat-box-header")));

    await suite.app.drag("dragEnter", header, files);
    await suite.app.drag("dragOver", header, files);
    expect.soft(await isMarked()).toBe(true);
    expect.soft(await isDark(), "while they are over it").toBe(true);

    await suite.app.drag("dragOver", ON_THE_PAGE, files);
    expect.soft(await isMarked()).toBe(false);
    expect.soft(await isDark(), "once they have left").toBe(true);
    await suite.app.drag("drop", ON_THE_PAGE, files);
    await heardByPage();
});

test("dropped files are attached and reach the model", async () => {
    await suite.app.dropOn(await chatBox(), ["notes.md", "pic.png"].map(suite.file));
    await expect.poll(attachedNames).toEqual(["notes.md", "pic.png"]);
    expect.soft(await isMarked()).toBe(false);
    expect.soft(await heardByPage()).toEqual([]);

    await suite.app.send("read @attached-files");

    const message = suite.backend.lastChat.messages.at(-1)!;

    expect.soft(message.content).toContain("### File name \"notes.md\"");
    expect.soft(message.images).toEqual([PNG_BASE64]);
});

test("files can be dropped on the message field and Send while a reply is written", async () => {
    suite.backend.replies.push({content: "slow answer", thinking: "Thinking.", pauseMs: 4000});
    await suite.app.type("take your time");
    await suite.app.page.keyboard.press("Enter");
    await expect.poll(() => suite.app.inputDisabled()).toBe(true);
    await heardByPage();

    await suite.app.dropOn(await input(), [suite.file("README")]);
    await suite.app.dropOn(await suite.app.withText(byTag("button"), "Send"), [suite.file("data.ts")]);
    await expect.poll(attachedNames).toEqual(["notes.md", "pic.png", "README", "data.ts"]);
    expect.soft(await suite.app.inputDisabled(), "the reply is still being written").toBe(true);
    expect.soft(await heardByPage()).toEqual([]);
    await expect.poll(lastText).toMatch(/slow answer$/);
});

test("a folder isn't attached, and the chat says what to do", async () => {
    fs.mkdirSync(suite.file("Trip"));
    await suite.app.dropOn(await suite.app.node(byClass("chat-log")), [suite.file("Trip")]);
    await expect.poll(lastText).toBe("ScribePal: Couldn't attach Trip: it couldn't be read. To attach a folder, attach the files in it.");
    expect(await attachedNames()).toHaveLength(4);
});

test("a pasted picture is attached; with text beside it, the text is pasted", async () => {
    await suite.app.removeAttachedFilesTag();
    await expect.poll(attachedNames).toEqual([]);
    await suite.app.type("see ");

    await paste(await input(), "", PNG_BASE64);
    await expect.poll(attachedNames).toEqual(["image.png"]);
    await paste(await input(), "", PNG_BASE64);
    await expect.poll(attachedNames, "a second one under a name of its own").toEqual(["image.png", "image-2.png"]);
    expect.soft(await suite.app.value(await input()), "the message stays as it was").toBe("see ");

    await paste(await input(), "1\t2", PNG_BASE64);
    await expect.poll(async () => suite.app.value(await input())).toBe("see 1 2");
    expect.soft(await attachedNames()).toHaveLength(2);
    expect.soft(await heardByPage(), "the page hears no paste").toEqual([]);
});

test("a minimized chat box opens on a drop, inside the window", async () => {
    await suite.app.clickText(byClass("header-button"), "−");

    const [x, y] = await suite.app.centre(await suite.app.node(byClass("chat-box-header")));

    await suite.app.page.mouse.move(x - 150, y);
    await suite.app.page.mouse.down();
    await suite.app.page.mouse.move(x - 150, 890, {steps: 5});
    await suite.app.page.mouse.up();
    await suite.app.dropOn(await chatBox(), [suite.file("notes.md")]);
    await expect.poll(attachedNames).toEqual(["image.png", "image-2.png", "notes.md"]);
    await input();
    await expect.poll(async () => (await suite.app.edges(await chatBox())).bottom).toBe(900);
});

test("a file dropped while the files dialog is open leaves an unsaved deletion alone", async () => {
    const listed = () => suite.app.texts(byClass("list-group-item"));

    await suite.app.clickTag("@attached-files");
    await expect.poll(listed).toEqual(["image.png", "image-2.png", "notes.md"]);
    await suite.app.click(await suite.app.node(byClass("delete-file")));
    await expect.poll(listed).toEqual(["image-2.png", "notes.md"]);

    await suite.app.dropOn(await suite.app.node(byClass("attached-files-modal")), [suite.file("README")]);
    await expect.poll(listed).toEqual(["image-2.png", "notes.md", "README"]);

    await suite.app.closeDialog("attached-files-modal");
    await expect.poll(attachedNames).toEqual(["image-2.png", "notes.md", "README"]);
});

test("the page hears no paste into a dialog either", async () => {
    await suite.app.clickButton("Prompt");

    const fields = findAll(await suite.app.node(byClass("prompt-modal")), byTag("textarea"));

    expect(fields.length).toBeGreaterThan(0);
    await heardByPage();

    for (const field of fields) {
        await paste(field, "a secret", PNG_BASE64);
        await expect.poll(() => suite.app.value(field)).toContain("a secret");
    }

    expect(await heardByPage()).toEqual([]);
});
