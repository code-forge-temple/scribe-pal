/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {ScribePal, waitFor} from "./support/scribePal";
import {and, attr, byClass, byTag} from "./support/shadowDom";
import {MD_TEXT, openScribePal, SAMPLE_FILES} from "./support/suite";

const NAMES = ["notes.md", "pic.png", "report.pdf", "data.ts", "README"];

const suite = openScribePal({agenticSignal: true}, (backend) => {
    backend.jobResult = "The files look fine.";
});

const b64 = (name: string) => SAMPLE_FILES[name].toString("base64");

const lastUserMessage = () => suite.backend.lastChat.messages.at(-1)!;

const tagTexts = () => suite.app.texts(byClass("tag"));

const viewerOpen = async () => (await suite.app.nodes(byClass("attached-files-modal"))).length > 0;

const PNG_IMAGE = and(byTag("img"), (node) => (attr(node, "src") ?? "").startsWith("data:image/png;base64,"));

test("the @ menu offers only what has data", async () => {
    const offered = () => suite.app.texts(byClass("chat-input-suggestion-value"));

    await suite.app.type("@", {escape: false});
    expect.soft(await offered(), "nothing captured or attached").toEqual([]);

    await suite.app.attach([suite.file("notes.md")]);
    await expect.poll(offered, "the files, once attached").toEqual(["@attached-files"]);

    // The open menu covers the tag.
    await suite.app.type("");
    await suite.app.removeAttachedFilesTag();
    await suite.app.type("@", {escape: false});
    await expect.poll(offered, "nothing again, once removed").toEqual([]);
    await suite.app.type("");
});

test("files of any kind attach, each stored under its own key", async () => {
    await suite.app.attach(NAMES.map(suite.file));

    const pending = await suite.app.pending();
    const storage = await suite.app.storage();

    expect.soft(pending.map((file) => file.name), "five files pending, in order").toEqual(NAMES);
    expect.soft(pending.map((file) => file.kind), "kinds by extension or bytes").toEqual(["text", "image", "binary", "text", "text"]);
    expect.soft(pending.map((file) => file.mimeType), "types: text by extension, never the browser's video/mp2t for .ts")
        .toEqual(["text/markdown", "image/png", "application/pdf", "text/plain", "text/plain"]);
    expect.soft(pending.map((file) => file.size), "sizes").toEqual(NAMES.map((name) => SAMPLE_FILES[name].length));
    expect.soft(pending.map((file) => storage[`attachedFile:${file.id}`]), "each file's bytes under its own key").toEqual(NAMES.map(b64));
    expect.soft(JSON.stringify(storage.tabs), "not in the chat box state").not.toContain(b64("notes.md"));
    expect.soft(await tagTexts(), "one reference for them all: only what can be typed is listed").toEqual([expect.stringMatching(/^@attached-files/)]);
});

test("a message gives the model the files and shows them as tags", async () => {
    const pending = await suite.app.pending();
    const log = await suite.app.send("what is in @attached-files?");
    const user = lastUserMessage();

    expect.soft(user.content, "the tag reads as the attached files").toContain("what is in the attached files?");
    expect.soft(user.content, "a Markdown file in a fence longer than its own").toContain(`### File name "notes.md"\n\`\`\`\`markdown\n${MD_TEXT}\n\`\`\`\``);
    expect.soft(user.content, "the image by its heading").toContain("### Image 1 (file name \"pic.png\") attached");
    expect.soft(user.images, "its bytes in images").toEqual([b64("pic.png")]);
    expect.soft(user.content, "a PDF named only").toContain("### File name \"report.pdf\"\n[Binary attachment: report.pdf]");
    expect.soft(user.content).not.toContain("%PDF");
    expect.soft(user.content, "TypeScript as text").toContain("### File name \"data.ts\"\n```typescript\nconst answer");
    expect.soft(user.content, "a README without extension as text").toContain("### File name \"README\"\n```text\nRead me first.");
    expect.soft(Object.keys(user), "no file list passed on to Ollama").not.toContain("files");

    const sent = log.find((message) => message.sender === "user");

    expect.soft(sent?.text, "the message keeps what was typed").toBe("what is in @attached-files?");
    expect.soft(sent?.attachments?.map((file) => file.id), "and its files").toEqual(pending.map((file) => file.id));
    expect.soft(await tagTexts(), "one tag per file under the message").toEqual(expect.arrayContaining(NAMES));
    expect.soft((await suite.app.texts(byClass("chat-message"))).some((text) => text.includes("Read me first")), "the files aren't shown in the message").toBe(false);
});

test("a follow-up without the tag still carries the earlier files", async () => {
    await suite.app.send("and the picture?");

    const {messages} = suite.backend.lastChat;
    const first = messages.find((message) => message.role === "user" && message.content.includes("the attached files"));

    expect.soft(first?.content, "the earlier message still has its files").toContain("### File name \"notes.md\"");
    expect.soft(first?.images, "and its image").toHaveLength(1);
    expect.soft(messages.at(-1)?.images ?? [], "the new message has none").toHaveLength(0);
    expect.soft(messages.at(-1)?.content).toMatch(/and the picture\?$/);
});

test("a tag opens the viewer at its file, view only", async () => {
    await suite.app.clickTag("pic.png");
    await expect.poll(viewerOpen).toBe(true);
    await expect.poll(async () => (await suite.app.nodes(PNG_IMAGE)).filter((node) => attr(node, "class") !== "loading").length, "the image shows").toBe(1);

    const [image] = await suite.app.nodes(PNG_IMAGE);

    expect.soft(attr(image, "src"), "opens on the clicked image").toBe(`data:image/png;base64,${b64("pic.png")}`);
    expect.soft(await suite.app.nodes(byClass("file-preview-loading")), "the loader goes once the image shows").toHaveLength(0);
    expect.soft(await suite.app.texts(byTag("button")), "no Clear").not.toContain("Clear");
    expect.soft(await suite.app.nodes(byClass("delete-file")), "no delete icons").toHaveLength(0);
    expect.soft(await suite.app.texts(byClass("list-group-item")), "lists the message's five files").toEqual(NAMES);
    expect.soft(await suite.app.texts(byClass("selected")), "the clicked one selected").toEqual(["pic.png"]);

    await suite.app.clickText(byClass("list-group-item"), "README");

    const fileContent = and(byTag("textarea"), (node) => attr(node, "name") === "fileContent");

    await expect.poll(async () => suite.app.value(await suite.app.node(fileContent)), "a text file's text").toBe("Read me first.\n");

    await suite.app.clickText(byClass("list-group-item"), "report.pdf");
    await expect.poll(async () => (await suite.app.texts(byClass("file-preview"))).join(" "), "another file's type and size")
        .toMatch(new RegExp(`application/pdf.*${SAMPLE_FILES["report.pdf"].length} B`));

    await suite.app.closeDialog("attached-files-modal");
    await expect.poll(viewerOpen, "Close closes it").toBe(false);
});

test("a command gets every file's bytes; its message keeps only their keys", async () => {
    const pending = await suite.app.pending();
    const log = await suite.app.send("/research check @attached-files");
    const command = suite.backend.commandBodies.at(-1);

    expect.soft(command?.value.text, "the text without the tag").toBe("check");
    expect.soft(command?.value.files.map(({name, mimeType, base64}) => ({name, mimeType, base64})), "every file with its bytes, name and type")
        .toEqual(pending.map(({name, mimeType}) => ({name, mimeType, base64: b64(name!)})));
    expect.soft(command?.value.files.some((file) => "fileId" in file)).toBe(false);

    const commandMessage = log.find((message) => message.command);

    expect.soft(commandMessage?.attachments, "its message keeps the files").toHaveLength(5);
    expect.soft(commandMessage?.command?.body.value.files.every((file) => "fileId" in file && !("base64" in file)), "its body only their keys").toBe(true);

    const inHistory = suite.backend.lastChat.messages.find((message) => message.content.includes("/research check"));

    expect.soft(inHistory?.content, "the chat model answers from the result, without the files").not.toContain("### File name");
    expect.soft(inHistory?.images ?? []).toHaveLength(0);
    expect.soft((await tagTexts()).filter((text) => text === "pic.png"), "tags under the command message too").toHaveLength(2);
});

test("rewinding to the first message keeps the files it and the attachments use", async () => {
    const before = suite.backend.chatBodies.length;

    await suite.app.click(await suite.app.node(byClass("resend-message")));
    await waitFor(async () => suite.backend.chatBodies.length > before && !(await suite.app.log()).at(-1)?.loading, "the re-sent message's reply", 10000);
    await suite.app.page.waitForTimeout(500);

    expect.soft((await suite.app.log()).filter((message) => !message.modelSwitch), "back to the first message and its reply").toHaveLength(2);
    expect.soft(lastUserMessage().content, "re-sent with its files").toContain("### File name \"notes.md\"");
    expect.soft(await suite.app.fileKeys(), "no file deleted").toHaveLength(5);
});

test("a file is deleted once nothing uses it", async () => {
    await suite.app.removeAttachedFilesTag();
    await expect.poll(async () => (await suite.app.pending()).length, "× empties the attachments").toBe(0);
    await suite.app.page.waitForTimeout(500);
    expect.soft(await suite.app.fileKeys(), "but keeps files a message uses").toHaveLength(5);

    await suite.app.click(await suite.app.node(byClass("delete-message")));
    await expect.poll(() => suite.app.fileKeys(), "deleting the last message using them deletes them").toHaveLength(0);
});

test("a command whose file is gone says so", async () => {
    await suite.app.attach([suite.file("pic.png")]);

    const log = await suite.app.send("/research look at @attached-files");
    const picture = (await suite.app.pending())[0];
    const commandIndex = log.findIndex((message) => message.command);

    await suite.app.removeStorage(`attachedFile:${picture.id}`);
    await suite.app.click(await suite.app.node(byClass("resend-message"), log.slice(0, commandIndex).filter((message) => message.sender === "user").length));
    await expect.poll(async () => (await suite.app.log()).at(-1)?.text).toMatch(/pic\.png is no longer stored\. Attach it again, then re-send\./);

    await suite.app.click(await suite.app.node(byClass("delete-message")));
    await suite.app.page.waitForTimeout(300);
    await suite.app.click(await suite.app.node(byClass("delete-message")));
    await suite.app.removeAttachedFilesTag();
    await suite.app.page.waitForTimeout(500);
});

test("a file kept by an earlier version (text, no id) doesn't block sending", async () => {
    await suite.app.openChatBox({attachedFiles: [{name: "old.txt", content: "old text"}]});
    expect.soft((await tagTexts()).some((text) => text.startsWith("@attached-files")), "an entry without id isn't offered").toBe(false);

    await suite.app.attach([suite.file("README")]);

    const before = suite.backend.chatBodies.length;
    const log = await suite.app.send("read @attached-files");

    expect.soft(suite.backend.chatBodies.length, "the message goes out").toBe(before + 1);
    expect.soft(lastUserMessage().content, "with the stored file").toContain("### File name \"README\"");
    expect.soft(lastUserMessage().content, "and not the old one").not.toContain("old.txt");
    expect.soft(log.at(-1)?.text).toMatch(/ok$/);
});

test("a second file of the same name gets a name of its own", async () => {
    await suite.app.attach([suite.file("notes.md")]);
    await suite.app.attach([suite.file("notes.md")]);
    expect((await suite.app.pending()).filter((file) => file.id).map((file) => file.name)).toEqual(expect.arrayContaining(["notes.md", "notes-2.md"]));
});

test("a file the model gets by name only isn't read", async () => {
    await suite.app.attach([suite.file("report.pdf")]);

    const pdf = (await suite.app.pending()).find((file) => file.name === "report.pdf")!;

    await suite.app.removeStorage(`attachedFile:${pdf.id}`);
    await suite.app.send("check @attached-files");
    expect.soft(lastUserMessage().content).toContain("### File name \"report.pdf\"\n[Binary attachment: report.pdf]");
    expect.soft(lastUserMessage().content).not.toContain("No longer stored");
});

test("files up to 47 MB attach; a bigger one is refused, saying so", async () => {
    const before = (await suite.app.pending()).length;

    await suite.app.attach([suite.writeFile("ok-47.bin", Buffer.alloc(47 * 1024 * 1024, 7))]);
    expect.soft((await suite.app.pending()).map((file) => file.name), "a 47 MB file attaches").toContain("ok-47.bin");
    expect.soft(await suite.app.pending()).toHaveLength(before + 1);

    await suite.app.chooseFiles([suite.writeFile("over-50.bin", Buffer.alloc(50 * 1024 * 1024, 7))]);
    await expect.poll(async () => (await suite.app.log()).map((message) => message.text), {message: "a 50 MB file is refused", timeout: 15000})
        .toContain("ScribePal: Couldn't attach over-50.bin: it's 50.0 MB, and files can be up to 47.0 MB.");
});

test("closing the chat box deletes its files and its state", async () => {
    expect(await suite.app.fileKeys(), "files exist before").not.toHaveLength(0);

    await suite.app.click(await suite.app.node(byClass("header-button"), "last"));
    await expect.poll(() => suite.app.fileKeys(), "its files").toHaveLength(0);
    await expect.poll(async () => Object.keys(await suite.app.chatBoxes()), "its saved state").toEqual([]);
});

test("closing a tab deletes its chat boxes' files, not another tab's", async () => {
    const page = await suite.app.context.newPage();

    await page.goto(`${suite.backend.url}/page2.html`);

    const tabId = await ScribePal.tabIdOf(suite.app.extension, page.url());
    const file = {id: "t-1", name: "a.txt", mimeType: "text/plain", size: 1, kind: "text"};
    const {tabs = {}} = await suite.app.storage() as {tabs?: Record<string, unknown>};

    await suite.app.setStorage({
        "attachedFile:t-1": "YQ==",
        "attachedFile:t-2": "Yg==",
        "attachedFile:t-keep": "Yw==",
        tabs: {
            ...tabs,
            [tabId]: {chatBoxes: {
                b1: {attachedFiles: [file]},
                b2: {chatBoxChatLog: [{id: "m", sender: "user", text: "x", attachments: [{...file, id: "t-2"}]}]},
            }},
            999999: {chatBoxes: {b: {attachedFiles: [{...file, id: "t-keep"}]}}},
        },
    });
    await page.close();
    await expect.poll(() => suite.app.fileKeys()).toEqual(["attachedFile:t-keep"]);
});
