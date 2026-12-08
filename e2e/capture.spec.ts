/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {and, attr, byClass, byTag, findAll} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const FIRST = "First paragraph to capture.";

const suite = openScribePal({viewport: {width: 1400, height: 1000}}, (backend) => {
    backend.page = "<!doctype html><body style='margin:0;font:20px sans-serif'>"
        + `<p id='first' style='margin:40px'>${FIRST}</p><p id='second' style='margin:40px'>Second paragraph to capture.</p>`
        + "<div id='area' style='margin:40px;width:300px;height:200px;background:#c33'></div></body>";
});

const captureButton = async (which: "text" | "image") => suite.app.withText(byTag("button"), /^Capture/, which === "text" ? 0 : 1);

const captureText = async (selector: string) => {
    const {page} = suite.app;

    await suite.app.click(await captureButton("text"));
    await page.waitForTimeout(300);

    const box = (await page.locator(selector).boundingBox())!;

    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    await page.waitForTimeout(150);
    await page.mouse.click(box.x + 20, box.y + box.height / 2);
};

const dialogText = async () => {
    const area = findAll(await suite.app.node(byClass("captured-text-modal")), byTag("textarea")).at(-1);

    return area ? suite.app.value(area) : undefined;
};

const stored = () => suite.app.box();

test("a new text capture waits in its dialog until Save stores it", async () => {
    await captureText("#first");
    await expect.poll(dialogText, "the dialog opens with the capture").toBe(FIRST);
    expect.soft(await suite.app.dialogLabel("captured-text-modal"), "Save, not Close").toBe("Save");
    expect.soft((await stored()).capturedText, "nothing stored before Save").toBeFalsy();

    await suite.app.closeDialog("captured-text-modal");
    await expect.poll(async () => (await stored()).capturedText, "Save stores it").toBe(FIRST);
});

test("from the tag, the dialog shows what's stored, with Close", async () => {
    await suite.app.clickTag("@captured-text");
    await expect.poll(() => suite.app.dialogLabel("captured-text-modal")).toBe("Close");
    await suite.app.closeDialog("captured-text-modal");
});

test("a capture dropped by opening another dialog leaves the stored one", async () => {
    await captureText("#second");
    await expect.poll(() => suite.app.dialogLabel("captured-text-modal"), "the second capture says Save").toBe("Save");

    await suite.app.clickButton("Prompt");
    await expect.poll(() => suite.app.dialogLabel("prompt-modal")).not.toBe("(no dialog)");
    expect.soft((await stored()).capturedText, "another dialog drops the unsaved capture").toBe(FIRST);

    await suite.app.closeDialog("prompt-modal");
    await suite.app.clickTag("@captured-text");
    await expect.poll(dialogText, "reopening shows the stored one").toBe(FIRST);
    expect.soft(await suite.app.dialogLabel("captured-text-modal")).toBe("Close");
    await suite.app.closeDialog("captured-text-modal");
});

test("a new image capture waits in its dialog until Save stores it", async () => {
    const {page} = suite.app;

    await suite.app.click(await captureButton("image"));
    await page.waitForTimeout(500);

    const area = (await page.locator("#area").boundingBox())!;

    await page.mouse.move(area.x + 10, area.y + 10);
    await page.mouse.down();
    await page.mouse.move(area.x + 150, area.y + 100, {steps: 8});
    await page.mouse.up();

    await expect.poll(() => suite.app.dialogLabel("image-modal"), "Save, not Close").toBe("Save");
    expect.soft(await suite.app.nodes(and(byTag("img"), (node) => (attr(node, "src") ?? "").startsWith("data:image/png"))), "the dialog shows the capture").toHaveLength(1);
    expect.soft((await stored()).capturedImage, "nothing stored before Save").toBeFalsy();

    await suite.app.closeDialog("image-modal");
    await expect.poll(async () => (await stored()).capturedImage ?? "", "Save stores it").toMatch(/^data:image\/png/);

    await suite.app.clickTag("@captured-image");
    await expect.poll(() => suite.app.dialogLabel("image-modal"), "from the tag: Close").toBe("Close");
});
