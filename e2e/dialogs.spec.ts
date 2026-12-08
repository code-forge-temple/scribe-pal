/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {attr, byClass, byTag, findAll} from "./support/shadowDom";
import {openScribePal, PNG_BASE64} from "./support/suite";

const CAPTURED = "Captured paragraph.";

const DIALOGS = ["captured-text-modal", "image-modal", "attached-files-modal", "prompt-modal", "llm-settings-modal", "new-model-modal"];

const suite = openScribePal({viewport: {width: 1400, height: 1200}, chatBox: {
    capturedText: CAPTURED,
    capturedImage: `data:image/png;base64,${PNG_BASE64}`,
    promptMessage: "Answer briefly.",
}});

const editableArea = async (dialogClass: string) => {
    const area = findAll(await suite.app.node(byClass(dialogClass)), (node) => node.nodeName === "TEXTAREA" && attr(node, "class") !== "textarea-single-line").at(-1);

    if (!area) throw new Error(`the ${dialogClass} has no text to edit`);

    return area;
};

const typeInDialog = async (dialogClass: string, keys: string[]) => {
    await suite.app.click(await editableArea(dialogClass));
    await suite.app.page.keyboard.press("End");

    for (const key of keys) await suite.app.page.keyboard.press(key);

    await suite.app.page.waitForTimeout(200);
};

const buttonWidth = async (dialogClass: string) => suite.app.width(await suite.app.dialogButton(dialogClass));

const openDialogs = async () => {
    const open: string[] = [];

    for (const dialogClass of DIALOGS) if ((await suite.app.nodes(byClass(dialogClass))).length) open.push(dialogClass);

    return open.join();
};

const expectCloseUntilEdited = async (dialogClass: string) => {
    await expect.poll(() => suite.app.dialogLabel(dialogClass), "opens with Close").toBe("Close");

    const closeWidth = await buttonWidth(dialogClass);

    await typeInDialog(dialogClass, ["!"]);
    await expect.poll(() => suite.app.dialogLabel(dialogClass), "Save once edited").toBe("Save");
    expect.soft(await buttonWidth(dialogClass), "the button keeps its width").toBe(closeWidth);

    await typeInDialog(dialogClass, ["Backspace"]);
    await expect.poll(() => suite.app.dialogLabel(dialogClass), "Close again when the edit is undone").toBe("Close");
    await suite.app.closeDialog(dialogClass);
};

test("captured text: Close until edited, Save once it is", async () => {
    await suite.app.clickTag("@captured-text");
    await expectCloseUntilEdited("captured-text-modal");
});

test("captured image: Close, as nothing in it can change but Clear", async () => {
    await suite.app.clickTag("@captured-image");
    await expect.poll(() => suite.app.dialogLabel("image-modal")).toBe("Close");
    await suite.app.closeDialog("image-modal");
});

test("prompt: Close until edited, Save once it is", async () => {
    await suite.app.clickButton("Prompt");
    await expectCloseUntilEdited("prompt-modal");
});

test("files: Close until a file is deleted, and Save keeps the deletion", async () => {
    await suite.app.attach([suite.file("notes.md"), suite.file("pic.png")]);
    await suite.app.clickTag("@attached-files");
    await expect.poll(() => suite.app.dialogLabel("attached-files-modal"), "opens with Close").toBe("Close");

    await suite.app.click(await suite.app.node(byClass("delete-file")));
    await expect.poll(() => suite.app.dialogLabel("attached-files-modal"), "Save once a file is deleted").toBe("Save");

    await suite.app.closeDialog("attached-files-modal");
    await expect.poll(async () => (await suite.app.pending()).map((file) => file.name), "Save kept the deletion").toEqual(["pic.png"]);
});

test("one dialog at a time: opening one closes the open one, its unsaved edits dropped", async () => {
    await suite.app.clickTag("@captured-text");
    await typeInDialog("captured-text-modal", ["!"]);

    await suite.app.clickButton("Prompt");
    await expect.poll(openDialogs, "Prompt closes the captured text dialog").toBe("prompt-modal");

    await suite.app.click(await suite.app.node(byClass("settings-model")));
    await expect.poll(openDialogs, "the header's settings close Prompt").toBe("llm-settings-modal");

    await suite.app.clickTag("@captured-text");
    await expect.poll(openDialogs, "the captured text dialog closes the settings").toBe("captured-text-modal");
    expect.soft(await suite.app.value(await editableArea("captured-text-modal")), "the unsaved edit is gone").toBe(CAPTURED);
    expect.soft(await suite.app.dialogLabel("captured-text-modal")).toBe("Close");
});

test("an unsaved deletion is undone when another dialog closes the files dialog", async () => {
    await suite.app.attach([suite.file("notes.md")]);
    await suite.app.clickTag("@attached-files");
    await suite.app.click(await suite.app.node(byClass("delete-file")));
    await expect.poll(() => suite.app.dialogLabel("attached-files-modal")).toBe("Save");

    await suite.app.clickTag("@captured-image");
    await expect.poll(openDialogs, "the image dialog closes the files dialog").toBe("image-modal");

    await suite.app.clickTag("@attached-files");
    await expect.poll(() => suite.app.texts(byClass("list-group-item")), "both files are back").toEqual(["pic.png", "notes.md"]);
    expect.soft(await suite.app.dialogLabel("attached-files-modal")).toBe("Close");
});

test("the model download dialog: Close, and Download waits for a name", async () => {
    const buttons = async () => findAll(await suite.app.node(byClass("new-model-modal")), byTag("button"));
    const downloadDisabled = async () => attr((await buttons())[1], "disabled") !== undefined;
    const typeName = async (keys: string[]) => {
        await suite.app.click(findAll(await suite.app.node(byClass("new-model-modal")), byTag("textarea"))[0]);
        await suite.app.page.keyboard.press("Control+A");
        await suite.app.page.keyboard.press("Backspace");

        for (const key of keys) await suite.app.page.keyboard.press(key);

        await suite.app.page.waitForTimeout(200);
    };

    await suite.app.selectModel("NEW");
    expect.soft(await suite.app.textOf((await buttons())[0]), "Close").toBe("Close");
    expect.soft(await downloadDisabled(), "Download disabled while the name is empty").toBe(true);

    await typeName(["Space", "Space"]);
    expect.soft(await downloadDisabled(), "spaces alone keep it disabled").toBe(true);

    await typeName(["l", "l", "a", "m", "a"]);
    expect.soft(await downloadDisabled(), "a name enables Download").toBe(false);
});
