/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {and, attr, byClass, byTag, DomNode} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const TRIP = `# Trip to London

Book the hotel
**before Friday**. See [what to pack](#what-to-pack).

${"More about the trip.\n\n".repeat(60)}## What to pack

An umbrella.
`;

const FILES: Record<string, string> = {
    "trip.md": TRIP,
    "costs.csv": ["City;Amount", ...Array.from({length: 600}, (_, i) => `Tokyo;${i},50`)].join("\r\n"),
    "answer.ts": `${"const answer = 42; // the answer\n".repeat(80)}`,
    "plain.txt": "Just text.",
};

const HEIGHT = 800;

const suite = openScribePal({viewport: {width: 1400, height: HEIGHT}}, (backend) => {
    backend.page = "<!doctype html><title>Tall</title><body style='margin:0'><div style='height:5000px'>Tall page</div></body>";
});

const preview = () => suite.app.node(byClass("file-preview"));

const open = async (name: string) => {
    await suite.app.clickText(byClass("list-group-item"), name);
    await expect.poll(() => suite.app.texts(byClass("selected"))).toEqual([name]);
};

const scrollTop = async () => suite.app.call<number>(await preview(), "function () { return this.scrollTop; }");

const styleOf = (node: DomNode, property: string) => suite.app.call<string>(node, "function (name) { return getComputedStyle(this)[name]; }", property);

const box = async (node: DomNode) => suite.app.call<{left: number; right: number; height: number}>(node, `function () {
    const {left, right, height} = this.getBoundingClientRect();
    return {left, right, height};
}`);

test("a Markdown file shows formatted, and a link to one of its headings goes there, not to the page's", async () => {
    await suite.app.attach(Object.entries(FILES).map(([name, text]) => suite.writeFile(name, Buffer.from(text))));
    await suite.app.clickTag("@attached-files");
    expect.soft(await styleOf(await suite.app.withText(byTag("h1"), "Trip to London"), "fontWeight")).toBe("700");
    expect.soft(await styleOf(await suite.app.withText(byTag("p"), "More about the trip."), "marginBottom"), "paragraphs keep their distance").toBe("8px");
    expect.soft((await box(await suite.app.node(byClass("contents")))).height, "the dialog takes its share of the window").toBe(0.6 * HEIGHT);

    const address = suite.app.page.url();

    await suite.app.clickText(byTag("a"), "what to pack");
    await expect.poll(scrollTop).toBeGreaterThan(500);
    expect.soft(suite.app.page.url()).toBe(address);
    expect.soft(await suite.app.page.evaluate(() => window.scrollY)).toBe(0);
});

test("a CSV file shows as a table, from its top, whose header stays while it scrolls", async () => {
    await open("costs.csv");
    await expect.poll(async () => (await suite.app.texts(byTag("th"))).join()).toBe("City,Amount");
    expect.soft(await suite.app.texts(byClass("table-cut"))).toEqual(["Only the first 500 rows are shown."]);
    expect.soft(await scrollTop(), "not where the last file was left").toBe(0);

    await suite.app.page.mouse.move(...await suite.app.centre(await preview()));
    await suite.app.page.mouse.wheel(0, 3000);
    await expect.poll(scrollTop).toBeGreaterThan(2000);

    const offset = "function () { return this.getBoundingClientRect().top - this.closest('.file-preview').getBoundingClientRect().top; }";

    expect.soft(await suite.app.call<number>(await suite.app.node(byTag("thead")), offset)).toBeLessThan(5);
});

test("a code file shows in colour, any other text as it is", async () => {
    await open("answer.ts");

    const word = await suite.app.withText(and(byTag("span"), (node) => /color/.test(attr(node, "style") ?? "")), "const");

    expect.soft(await styleOf(word, "color")).toBe("rgb(198, 120, 221)");

    await open("plain.txt");
    await expect.poll(async () => suite.app.value(await suite.app.node(and(byTag("textarea"), (node) => attr(node, "name") === "fileContent")))).toBe("Just text.");
});

test("the dialog keeps its width from file to file, and gives way in a narrow window", async () => {
    const dialog = async () => box(await suite.app.node(byClass("attached-files-modal")));
    const wide = await dialog();

    await open("trip.md");
    expect.soft(await dialog()).toEqual(wide);

    await suite.app.page.setViewportSize({width: 700, height: 500});
    await expect.poll(async () => (await dialog()).right).toBeLessThanOrEqual(700);
    expect.soft((await dialog()).left).toBeGreaterThanOrEqual(0);
    expect.soft((await box(await preview())).right).toBeLessThanOrEqual(700);
});
