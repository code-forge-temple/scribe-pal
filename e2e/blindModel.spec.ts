/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {byClass} from "./support/shadowDom";
import {openScribePal, PNG_BASE64} from "./support/suite";

const NOTE = "blind:latest can't see images: a message sends it only their names.";

const suite = openScribePal({agenticSignal: true}, (backend) => {
    backend.models = ["mock:latest", "blind:latest"];
    backend.blindModels = ["blind:latest"];
});

const notes = () => suite.app.texts(byClass("references-note"));

const imagesSent = () => suite.backend.lastChat.messages.flatMap(({images}) => images ?? []);

const lastReply = async () => (await suite.app.log()).at(-1)?.text;

test("a note says when the chosen model can't see an attached image", async () => {
    await suite.app.attach([suite.file("notes.md")]);
    await suite.app.selectModel("blind:latest");
    expect.soft(await notes(), "none for a text file").toEqual([]);

    await suite.app.attach([suite.file("pic.png")]);
    await expect.poll(notes).toEqual([NOTE]);

    await suite.app.selectModel("mock:latest");
    await expect.poll(notes, "none for a model that sees it").toEqual([]);
});

test("a conversation with an image goes on with a model that can't see it", async () => {
    await suite.app.send("what is in @attached-files?");
    expect.soft(imagesSent(), "the first model sees it").toEqual([PNG_BASE64]);

    await suite.app.selectModel("blind:latest");
    suite.backend.replies.push("I can't see the picture.");
    await suite.app.send("and now, @attached-files?");
    expect.soft(await lastReply(), "Ollama doesn't refuse it").toMatch(/I can't see the picture\.$/);
    expect.soft(imagesSent()).toEqual([]);
    expect.soft(suite.backend.lastChat.messages.at(-1)?.content).toContain("### File name \"pic.png\"\n[pic.png: an image that isn't shown to you");
    expect.soft(suite.backend.lastChat.messages.at(-1)?.content, "its other files stay").toContain("### File name \"notes.md\"\n````markdown");

    await suite.app.selectModel("mock:latest");
    await suite.app.send("and the first model again?");
    expect.soft(imagesSent(), "which sees both again").toEqual([PNG_BASE64, PNG_BASE64]);
});

test("a command still gets the image", async () => {
    await suite.app.selectModel("blind:latest");
    await suite.app.send("/research look at @attached-files");
    expect(suite.backend.commandBodies.at(-1)?.value.files.map(({name, base64}) => ({name, base64}))).toContainEqual({name: "pic.png", base64: PNG_BASE64});
    expect.soft(await lastReply()).not.toContain("Sorry, there was an error");
});

test("the note counts a captured image too", async () => {
    await suite.app.openChatBox({chatBoxSelectedModel: "blind:latest", capturedImage: `data:image/png;base64,${PNG_BASE64}`});
    await expect.poll(notes).toEqual([NOTE]);

    await suite.app.send("what is @captured-image");
    expect.soft(imagesSent()).toEqual([]);
    expect.soft(suite.backend.lastChat.messages.at(-1)?.content).toContain("[an image that isn't shown to you, because you can't see images]");
    expect.soft(await lastReply()).toMatch(/ok$/);
});
