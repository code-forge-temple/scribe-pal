/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {byClass, findAll} from "./support/shadowDom";
import {openScribePal, PNG_BASE64} from "./support/suite";
import {waitFor} from "./support/scribePal";

const suite = openScribePal({viewport: {width: 1400, height: 1300}, agenticSignal: true}, (backend) => {
    backend.commands = [{command: "medical-analysis", description: "Reads medical images and lab reports."}];
    backend.jobResult = "Looks fine.";
});

const suggest = (request: string) => `\n\n\`\`\`command\n/medical-analysis ${request}\n\`\`\``;

const filesOnCard = async () => {
    const files = (await suite.app.nodes(byClass("command-suggestion-files"))).flatMap((node) => findAll(node, byClass("tag")));

    return Promise.all(files.map((file) => suite.app.textOf(file)));
};

const runSuggestion = async () => {
    const before = (await suite.app.log()).length;

    await suite.app.click(await suite.app.node(byClass("command-suggestion-run"), "last"));
    await waitFor(async () => {
        const log = await suite.app.log();

        return log.length > before && log.at(-1)?.sender !== "user" && !log.at(-1)?.loading && !/Running/.test(log.at(-1)?.text ?? "");
    }, "the suggested command's run to finish", 15000);
};

test("a suggestion before any message sent files says so, and runs nothing", async () => {
    suite.backend.replies.push(`I can't see a file.${suggest("what does @attached-files show?")}`);
    await suite.app.send("hello");
    expect.soft(suite.backend.lastChat.messages[0].content, "the model is told to write @attached-files for a command that reads files")
        .toContain("write @attached-files in its input where you refer to them");
    expect.soft(await filesOnCard(), "no files to name").toEqual([]);

    await runSuggestion();
    expect.soft(suite.backend.commandBodies, "nothing runs").toHaveLength(0);
    expect.soft((await suite.app.log()).at(-1)?.text).toContain("No message in this chat sent files for @attached-files");
});

test("Run passes on the files the conversation sent, whatever is attached now", async () => {
    await suite.app.attach([suite.file("pic.png")]);
    suite.backend.replies.push(`The wrist looks off.${suggest("what does @attached-files show about the wrist?")}`);
    await suite.app.send("can you analyse @attached-files?");

    await suite.app.removeAttachedFilesTag();
    await expect.poll(async () => (await suite.app.pending()).length, "the attachments are empty before Run").toBe(0);
    expect.soft(await filesOnCard(), "the card names what Run passes on").toEqual(["pic.png"]);

    await runSuggestion();

    const body = suite.backend.commandBodies.at(-1);

    expect.soft(body?.value.files.map(({name, base64}) => ({name, base64})), "the X-ray the conversation sent").toEqual([{name: "pic.png", base64: PNG_BASE64}]);
    expect.soft(body?.value.text, "the request's text, the tag taken out").toMatch(/^what does\s+show about the wrist\?$/);
    expect.soft((await suite.app.log()).filter((message) => message.command).at(-1)?.attachments?.map((file) => file.name), "the command message shows the file's tag")
        .toEqual(["pic.png"]);
});

// Later openings always fitted: the menu's stylesheet was missing only while the first one was measured.
test("the @ menu, opened for the first time near the window's edge, stays inside it", async () => {
    await suite.app.openChatBox({capturedText: "Some text.", chatBoxPosition: {left: "calc(100% - 530px)", top: "5px"}});
    await suite.app.type("Why did this mission matter to the people of the time? @", {escape: false});

    const menu = await suite.app.node(byClass("chat-input-suggestions"));

    expect((await suite.app.edges(menu)).right).toBeLessThanOrEqual(1400 - 8);
});
