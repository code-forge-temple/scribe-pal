/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {expect, test} from "@playwright/test";
import {and, byClass, byTag, DomNode, findAll, NodeTest} from "./support/shadowDom";
import {openScribePal} from "./support/suite";

const suite = openScribePal({
    viewport: {width: 1400, height: 1000},
    agenticSignal: true,
    chatBox: {chatBoxPosition: {left: "300px", top: "20px"}, chatBoxSize: {height: 900}},
});

const card = (source: string, id: string, name: string) => ({card: "structure", data: {source, id, name}});

const TITLE = "A TITLE LONG ENOUGH TO TAKE TWO LINES IN THE USUAL CHAT BOX, AS THOSE OF THE PDB DO";

const column = (value: number) => value.toFixed(4).padStart(10);

// A tetrahedron of oxygens around a carbon.
const SDF = [
    "molecule", "  test", "", "  5  4  0     0  0  0  0  0  0999 V2000",
    ...[[0, 0, 0, "C"], [1, 1, 1, "O"], [-1, -1, 1, "O"], [-1, 1, -1, "O"], [1, -1, -1, "O"]]
        .map(([x, y, z, atom]) => `${column(x as number)}${column(y as number)}${column(z as number)} ${atom}   0  0  0  0  0  0  0  0  0  0  0  0`),
    "  1  2  1  0  0  0  0", "  1  3  1  0  0  0  0", "  1  4  1  0  0  0  0", "  1  5  1  0  0  0  0", "M  END", "$$$$", "",
].join("\n");

const CIF_COLUMNS = [
    "group_PDB", "id", "type_symbol", "label_atom_id", "label_comp_id", "label_asym_id", "label_seq_id", "Cartn_x", "Cartn_y", "Cartn_z", "B_iso_or_equiv",
    "auth_seq_id", "auth_asym_id",
];

const residue = (i: number) => {
    const at = [i * 1.5, 3 * Math.cos(i), 3 * Math.sin(i)].map((value) => value.toFixed(2)).join(" ");

    return `ATOM ${i} C CA ALA A ${i} ${at} 10.0 ${i} A`;
};

const CIF = ["data_1TST", "loop_", ...CIF_COLUMNS.map((name) => `_atom_site.${name}`), ...Array.from({length: 12}, (_, i) => residue(i + 1)), "#", ""].join("\n");

const PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/1";

const ANSWERS: Record<string, string> = {
    [`${PUBCHEM}/record/SDF?record_type=3d`]: SDF,
    [`${PUBCHEM}/property/Title/JSON`]: JSON.stringify({PropertyTable: {Properties: [{Title: "Testane"}]}}),
    "https://files.rcsb.org/download/1TST.cif": CIF,
    "https://data.rcsb.org/rest/v1/core/entry/1TST": JSON.stringify({struct: {title: TITLE}}),
};

const worker = () => suite.app.context.serviceWorkers()[0];

// In the worker itself: Playwright's routes don't reach its requests.
test.beforeAll(() => worker().evaluate((answers) => {
    const realFetch = globalThis.fetch;
    const scope = globalThis as typeof globalThis & {downloads: string[]};

    scope.downloads = [];
    scope.fetch = async (input, init) => {
        const url = String(input);

        if (!url.startsWith("https://")) return realFetch(input, init);

        scope.downloads.push(url);

        return new Response(answers[url] ?? "", {status: url in answers ? 200 : 404});
    };
}, ANSWERS));

const downloads = () => worker().evaluate(() => (globalThis as typeof globalThis & {downloads: string[]}).downloads);

const count = async (name: string) => (await suite.app.nodes(byClass(name))).length;

const run = async (result: unknown) => {
    suite.backend.jobResult = result;
    suite.backend.replies.push("Here it is.");
    await suite.app.send("/research a molecule");
};

/** How many of the picture's pixels are of the oxygens' red. */
const redIn = (canvas: DomNode) => suite.app.call<number>(canvas, `function () {
    const copy = document.createElement("canvas");
    copy.width = this.width;
    copy.height = this.height;
    const context = copy.getContext("2d");
    context.drawImage(this, 0, 0);
    const {data} = context.getImageData(0, 0, copy.width, copy.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 120 && data[i + 1] < 60 && data[i + 2] < 60) count++;
    return count;
}`);

const toEnd = async () => suite.app.call<number>(await suite.app.node(byClass("chat-log")), "function () { return this.scrollHeight - this.clientHeight - this.scrollTop; }");

test("a command's structure is drawn in 3D, turned by a drag and zoomed by the wheel, and the model is told of it", async () => {
    await run(["A molecule.", card("pubchem", "1", "Something")]);

    const canvas = await suite.app.node(byTag("canvas"));

    await expect.poll(() => redIn(canvas), "its oxygens show").toBeGreaterThan(100);
    expect.soft(await suite.app.texts(byClass("card-title"))).toEqual(["Testane"]);
    expect.soft(suite.backend.lastChat.messages.at(-1)?.content).toMatch(/A molecule\.\n\nThe user already sees the 3D structure[^\n]+\n\n3D structure: Something, PubChem 1/);

    const before = await redIn(canvas);
    const [x, y] = await suite.app.centre(canvas);

    await suite.app.page.mouse.move(x, y);
    // Down is closer, as in other molecule viewers.
    await suite.app.page.mouse.wheel(0, 300);
    await expect.poll(() => redIn(canvas), "closer").toBeGreaterThan(before * 1.1);

    const closer = await redIn(canvas);

    await suite.app.page.mouse.down();
    await suite.app.page.mouse.move(x + 60, y + 25, {steps: 5});
    await suite.app.page.mouse.up();
    await expect.poll(() => redIn(canvas), "turned").not.toBe(closer);

    await suite.app.page.mouse.move(x, y);
    await suite.app.page.mouse.down();
    // Below the page's text, where its body has ended.
    await suite.app.page.mouse.move(40, 800, {steps: 4});
    await suite.app.page.mouse.up();
    await suite.app.page.waitForTimeout(300);

    const letGo = await redIn(canvas);

    await suite.app.page.mouse.move(x - 60, y - 20, {steps: 4});
    await suite.app.page.mouse.move(x + 60, y + 30, {steps: 4});
    await suite.app.page.waitForTimeout(300);
    expect.soft(await redIn(canvas), "let go outside, it stays").toBe(letGo);
});

test("it opens large, and one its source doesn't have says so", async () => {
    await suite.app.click(await suite.app.node(byClass("card-enlarge")));
    await expect.poll(() => count("large-card-modal")).toBe(1);

    const inDialog = async (part: NodeTest) => findAll(await suite.app.node(byClass("large-card-modal")), part);

    await expect.poll(async () => (await inDialog(byTag("canvas"))).length).toBe(1);

    const [canvas] = await inDialog(byTag("canvas"));

    await expect.poll(() => redIn(canvas)).toBeGreaterThan(100);
    expect.soft(await inDialog(byClass("card-enlarge"))).toHaveLength(0);
    await suite.app.clickButton("Close");
    await expect.poll(() => count("large-card-modal")).toBe(0);

    await run(card("pubchem", "404", "Nothing"));
    await expect.poll(() => suite.app.texts(byClass("card-note"))).toEqual([expect.stringContaining("PubChem has no 3D model of 404")]);
});

test("in a box made wider, whose title above takes one line less, the chat still follows a long reply, and frees the molecules it leaves", async () => {
    await run([card("pdb", "1TST", "Long"), card("pubchem", "1", "Something")]);
    await expect.poll(() => suite.app.texts(byClass("card-title"))).toContain(TITLE);
    await expect.poll(() => count("structure-picture"), "drawn").toBe(1);

    const [x, y] = await suite.app.centre(await suite.app.node(and(byClass("resize-edge"), byClass("right"))));

    await suite.app.page.mouse.move(x, y);
    await suite.app.page.mouse.down();
    await suite.app.page.mouse.move(x + 400, y, {steps: 5});
    await suite.app.page.mouse.up();

    suite.backend.replies.push(Array.from({length: 60}, (_, i) => `Line ${i + 1}.`).join("\n\n"));
    await suite.app.send("write a long answer");
    await expect.poll(toEnd).toBeLessThan(2);
    await expect.poll(async () => (await suite.app.nodes(byTag("canvas"))).length, "freed").toBe(0);
    expect.soft(await count("structure-picture"), "each leaves its picture").toBe(3);
});

test("after a reload its file is downloaded again", async () => {
    const before = (await downloads()).length;

    await suite.app.reload();
    await expect.poll(() => suite.app.texts(byClass("card-title"))).toEqual(["Testane", "Nothing", TITLE, "Testane"]);
    expect((await downloads()).slice(before)).toContain("https://files.rcsb.org/download/1TST.cif");
});
