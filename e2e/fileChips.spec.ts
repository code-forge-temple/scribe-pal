/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {byClass, findAll} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const LONG_NAME = "quarterly-sales-report-for-the-london-and-tokyo-offices-final-version-3.md";

const suite = openScribePal({viewport: {width: 1400, height: 900}}, (backend) => {
    backend.page = "<!doctype html><title>Tall</title><body style='margin:0'><div style='height:5000px'>Tall page</div></body>";
});

const references = () => suite.app.node(byClass("references-list"));

const chipTexts = async () => Promise.all(findAll(await references(), byClass("tag-text")).map((chip) => suite.app.textOf(chip)));

const chip = async (name: string) => {
    const index = (await chipTexts()).indexOf(name);

    expect(index, `a chip for ${name}`).toBeGreaterThanOrEqual(0);

    return findAll(await references(), byClass("tag"))[index];
};

const removeChip = async (name: string) => suite.app.click(findAll(await chip(name), byClass("close-btn"))[0]);

const shownInDialog = () => suite.app.texts(byClass("selected"));

test("each attached file has a chip of its own, after the tag to type", async () => {
    await suite.app.attach([...["notes.md", "pic.png", "report.pdf"].map(suite.file), suite.writeFile(LONG_NAME, Buffer.from("# Sales"))]);
    await expect.poll(chipTexts).toEqual(["@attached-files", "notes.md", "pic.png", "report.pdf", LONG_NAME]);

    const isCut = await suite.app.call(findAll(await chip(LONG_NAME), byClass("tag-text"))[0], "function () { return this.scrollWidth > this.clientWidth; }");

    expect.soft(isCut, "a long name is cut").toBe(true);
    expect.soft(await suite.app.call(await chip(LONG_NAME), "function () { return this.title; }"), "and shown whole on hover").toBe(`Click to view ${LONG_NAME}`);
});

test("a chip opens the dialog at its file, another one switches to its own", async () => {
    await suite.app.click(await chip("pic.png"));
    await expect.poll(shownInDialog).toEqual(["pic.png"]);

    // By a script: the dialog covers the chips.
    await suite.app.call(await chip("report.pdf"), "function () { this.click(); }");
    await expect.poll(shownInDialog).toEqual(["report.pdf"]);

    await suite.app.clickText(byClass("list-group-item"), "notes.md");
    await expect.poll(shownInDialog).toEqual(["notes.md"]);
    await suite.app.closeDialog("attached-files-modal");

    await suite.app.clickTag("@attached-files");
    await expect.poll(shownInDialog, "the tag opens it at the first").toEqual(["notes.md"]);
    await suite.app.closeDialog("attached-files-modal");
});

test("a chip's × removes its file only, the stored one too", async () => {
    await removeChip("pic.png");
    await expect.poll(chipTexts).toEqual(["@attached-files", "notes.md", "report.pdf", LONG_NAME]);
    await expect.poll(() => suite.app.fileKeys()).toHaveLength(3);
    expect.soft(await suite.app.nodes(byClass("attached-files-modal")), "it doesn't open the dialog").toHaveLength(0);
});

test("many files scroll in their own rows, and the page stays where it is", async () => {
    const names = Array.from({length: 30}, (_, i) => `page-${i + 1}.txt`);

    await suite.app.attach(names.map((name) => suite.writeFile(name, Buffer.from("x"))));

    const [height, contents] = await suite.app.call<number[]>(await references(), "function () { return [this.clientHeight, this.scrollHeight]; }");

    expect.soft(height).toBeLessThanOrEqual(125);
    expect.soft(contents).toBeGreaterThan(height);

    await suite.app.page.mouse.move(...await suite.app.centre(await references()));
    await suite.app.page.mouse.wheel(0, 2000);
    await expect.poll(async () => suite.app.call(await references(), "function () { return this.scrollTop; }")).toBe(contents - height);
    await suite.app.page.mouse.wheel(0, 2000);
    await suite.app.page.waitForTimeout(400);
    expect.soft(await suite.app.page.evaluate(() => window.scrollY)).toBe(0);
});

test("the tag's × removes them all", async () => {
    await suite.app.removeAttachedFilesTag();
    await expect.poll(chipTexts).toEqual([]);
    await expect.poll(() => suite.app.fileKeys()).toHaveLength(0);
});
