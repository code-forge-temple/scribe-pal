/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import path from "node:path";
import {BrowserContext, CDPSession, chromium, Page} from "@playwright/test";
import type {AttachedFile, ChatMessage} from "../../src/tab/utils/types";
import {MockBackend} from "./mockBackend";
import {and, attr, byClass, byTag, DomNode, findAll, NodeTest} from "./shadowDom";

export const EXTENSION_DIR = path.resolve(import.meta.dirname, "../../dist/chrome");

export const BOX = "test-box";

export interface ChatBoxState {
    attachedFiles?: Partial<AttachedFile>[];
    chatBoxChatLog?: ChatMessage[];
    chatBoxMessage?: string;
    capturedText?: string;
    capturedImage?: string;
    chatBoxPosition?: {left: string; top: string};
    chatBoxSize?: {width?: number; height?: number};
}

export interface LaunchOptions {
    viewport?: {width: number; height: number};
    agenticSignal?: boolean;
    chatBox?: Record<string, unknown>;
}

type Which = "first" | "last" | number;

const MESSAGE_INPUT = and(byTag("textarea"), (node) => attr(node, "name") === "message");

const FILE_INPUT = and(byTag("input"), (node) => attr(node, "type") === "file");

const SET_SELECT_VALUE = "function (value) { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(this, value); "
    + "this.dispatchEvent(new Event('change', {bubbles: true})); }";

const until = async (condition: () => Promise<boolean>, timeout = 15000) => {
    for (let waited = 0; waited < timeout; waited += 200) {
        if (await condition()) return true;

        await new Promise((resolve) => setTimeout(resolve, 200));
    }

    return condition();
};

export const waitFor = async (condition: () => Promise<boolean>, what: string, timeout = 15000) => {
    if (!(await until(condition, timeout))) throw new Error(`Timed out after ${timeout} ms waiting for ${what}`);
};

const pick = (nodes: DomNode[], which: Which) => (which === "first" ? nodes[0] : which === "last" ? nodes.at(-1) : nodes[which]);

const isLastReplyDone = (log: ChatMessage[]) => {
    const last = log.at(-1);

    return Boolean(last) && !last?.loading && !/Running/.test(last?.text ?? "");
};

// The chat box lives in a closed shadow root, which Playwright's locators don't enter: the DOM is read and clicked through CDP, whose
// document can pierce it.
export class ScribePal {
    private constructor (
        readonly backend: MockBackend,
        readonly context: BrowserContext,
        readonly extension: Page,
        readonly page: Page,
        readonly tabId: number,
        private readonly cdp: CDPSession,
    ) {}

    static async launch (backend: MockBackend, {viewport = {width: 1400, height: 1400}, agenticSignal = false, chatBox = {}}: LaunchOptions = {}) {
        const context = await chromium.launchPersistentContext("", {
            channel: "chromium",
            headless: true,
            viewport,
            args: [`--disable-extensions-except=${EXTENSION_DIR}`, `--load-extension=${EXTENSION_DIR}`],
        });
        const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
        const extension = await context.newPage();

        await extension.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
        await extension.evaluate((settings) => chrome.storage.local.set(settings), {
            ollamaHost: backend.url,
            ...(agenticSignal ? {agenticSignalUrl: `${backend.url}/workflows/`, agenticSignalToken: "as_test"} : {}),
        });

        const page = await context.newPage();

        await page.goto(`${backend.url}/page.html`);
        await page.bringToFront();
        page.on("dialog", (dialog) => void dialog.accept());

        const app = new ScribePal(backend, context, extension, page, await ScribePal.tabIdOf(extension, page.url()), await context.newCDPSession(page));

        await app.openChatBox(chatBox);

        if (agenticSignal) await app.untilCommandsListed();

        return app;
    }

    static async tabIdOf (extension: Page, url: string) {
        const tabId = await extension.evaluate(async (url) => (await chrome.tabs.query({url}))[0]?.id, url);

        if (tabId === undefined) throw new Error(`no tab shows ${url}`);

        return tabId;
    }

    // As in use, the service worker draws the saved chat box when the page loads; drawing it by hand as well raced that and sometimes
    // drew it twice.
    async openChatBox (state: Record<string, unknown> = {}) {
        await this.setStorage({tabs: {[this.tabId]: {chatBoxes: {[BOX]: {
            chatBoxSelectedModel: "mock:latest",
            chatBoxPosition: {left: "calc(100% - 600px)", top: "5px"},
            ...state,
        }}}}});
        await this.reload();
    }

    // While several browsers start at once, the first request can miss its 5 s limit: typing the / anew asks again. A command sent
    // before the list arrives isn't known, and another message doesn't tell the model of the commands.
    private async untilCommandsListed () {
        const isListed = async () => (await this.nodes(byClass("chat-input-suggestion-value"))).length > 0;

        for (let attempt = 0; attempt < 6; attempt++) {
            await this.type("/", {escape: false});

            if (await until(isListed, 6000)) return this.type("");
        }

        throw new Error("the command list didn't arrive");
    }

    // The chat scrolls to its end once more 200 ms after it appears: a click before that can land beside its target.
    async reload () {
        await this.page.reload();
        await waitFor(async () => this.isShown(await this.node(MESSAGE_INPUT, "first", 10000)), "the chat box to show");
        await this.page.waitForTimeout(800);
    }

    // It's in the page before it's shown: on a busy computer for longer than a test waits.
    private isShown ({backendNodeId}: DomNode) {
        return this.cdp.send("DOM.getBoxModel", {backendNodeId}).then(() => true, () => false);
    }

    close () {
        return this.context.close();
    }

    storage () {
        return this.extension.evaluate(() => chrome.storage.local.get(null));
    }

    setStorage (items: Record<string, unknown>) {
        return this.extension.evaluate((items) => chrome.storage.local.set(items), items);
    }

    removeStorage (key: string) {
        return this.extension.evaluate((key) => chrome.storage.local.remove(key), key);
    }

    async fileKeys () {
        return Object.keys(await this.storage()).filter((key) => key.startsWith("attachedFile:"));
    }

    async chatBoxes (tabId = this.tabId): Promise<Record<string, ChatBoxState>> {
        const {tabs} = await this.storage() as {tabs?: Record<string, {chatBoxes?: Record<string, ChatBoxState>}>};

        return tabs?.[tabId]?.chatBoxes ?? {};
    }

    async box (): Promise<ChatBoxState> {
        return (await this.chatBoxes())[BOX] ?? {};
    }

    async log () {
        return (await this.box()).chatBoxChatLog ?? [];
    }

    async pending () {
        return (await this.box()).attachedFiles ?? [];
    }

    toTab (type: string) {
        return this.extension.evaluate(({tabId, type}) => chrome.tabs.sendMessage(tabId, {type}), {tabId: this.tabId, type});
    }

    async nodes (test: NodeTest) {
        const {root} = await this.cdp.send("DOM.getDocument", {depth: -1, pierce: true});

        return findAll(root, test);
    }

    async node (test: NodeTest, which: Which = "first", timeout = 10000) {
        let found: DomNode | undefined;

        await until(async () => Boolean(found = pick(await this.nodes(test), which)), timeout);

        if (!found) throw new Error(`no such node (${which})`);

        return found;
    }

    async textOf (node: DomNode) {
        const {outerHTML} = await this.cdp.send("DOM.getOuterHTML", {backendNodeId: node.backendNodeId});

        return outerHTML.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    }

    async texts (test: NodeTest) {
        return Promise.all((await this.nodes(test)).map((node) => this.textOf(node)));
    }

    async withText (test: NodeTest, text: string | RegExp, which: Which = "first", timeout = 10000) {
        const matches = async () => {
            const nodes = await this.nodes(test);
            const shown = await Promise.all(nodes.map((node) => this.textOf(node)));

            return nodes.filter((_, index) => (typeof text === "string" ? shown[index] === text : text.test(shown[index])));
        };
        let found: DomNode | undefined;

        await until(async () => Boolean(found = pick(await matches(), which)), timeout);

        if (!found) throw new Error(`nothing reads ${String(text)}`);

        return found;
    }

    async click (node: DomNode) {
        await this.cdp.send("DOM.scrollIntoViewIfNeeded", {backendNodeId: node.backendNodeId});

        const [x, y] = await this.centre(node);

        await this.page.mouse.click(x, y);
    }

    async clickText (test: NodeTest, text: string | RegExp, which: Which = "first") {
        await this.click(await this.withText(test, text, which));
    }

    async clickButton (label: string) {
        await this.clickText(byTag("button"), label, "last");
    }

    async centre (node: DomNode): Promise<[number, number]> {
        const {model} = await this.cdp.send("DOM.getBoxModel", {backendNodeId: node.backendNodeId});

        return [(model.border[0] + model.border[4]) / 2, (model.border[1] + model.border[5]) / 2];
    }

    async width (node: DomNode) {
        return (await this.cdp.send("DOM.getBoxModel", {backendNodeId: node.backendNodeId})).model.width;
    }

    async edges (node: DomNode) {
        const {border} = (await this.cdp.send("DOM.getBoxModel", {backendNodeId: node.backendNodeId})).model;

        return {top: border[1], right: border[2], bottom: border[5]};
    }

    async call<T> (node: DomNode, functionDeclaration: string, ...args: unknown[]): Promise<T> {
        const {object} = await this.cdp.send("DOM.resolveNode", {backendNodeId: node.backendNodeId});
        const {result} = await this.cdp.send("Runtime.callFunctionOn", {
            objectId: object.objectId,
            functionDeclaration,
            arguments: args.map((value) => ({value})),
            returnByValue: true,
        });

        return result.value as T;
    }

    value (node: DomNode) {
        return this.call<string>(node, "function () { return this.value; }");
    }

    async inputDisabled () {
        return this.call<boolean>(await this.node(MESSAGE_INPUT), "function () { return this.disabled; }");
    }

    // The chat grows and shifts as messages land, so a click can miss the input: click until it has the focus.
    async focusInput () {
        for (let attempt = 0; attempt < 5; attempt++) {
            const input = await this.node(MESSAGE_INPUT);

            await this.click(input);

            if (await this.call<boolean>(input, "function () { return this.getRootNode().activeElement === this; }")) return;

            await this.page.waitForTimeout(200);
        }

        throw new Error("the message input doesn't take the focus");
    }

    // Escape closes the menu that @ and / open, so Enter sends instead of picking from it.
    async type (text: string, {escape = true} = {}) {
        await this.focusInput();
        await this.page.keyboard.press("Control+A");
        await this.page.keyboard.press("Backspace");

        if (text) await this.page.keyboard.type(text);

        if (escape) await this.page.keyboard.press("Escape");

        await this.page.waitForTimeout(300);
    }

    async settle (before: number, added = 2, timeout = 24000) {
        await waitFor(async () => {
            const log = await this.log();

            return log.length >= before + added && isLastReplyDone(log);
        }, "the reply to finish", timeout);
        await this.page.waitForTimeout(300);

        return this.log();
    }

    async send (text: string) {
        const before = (await this.log()).length;

        await this.type(text);
        await this.page.keyboard.press("Enter");

        return this.settle(before);
    }

    async chooseFiles (paths: string[]) {
        await this.cdp.send("DOM.setFileInputFiles", {backendNodeId: (await this.node(FILE_INPUT)).backendNodeId, files: paths});
    }

    async attach (paths: string[]) {
        const before = (await this.pending()).length;

        await this.chooseFiles(paths);
        await waitFor(async () => (await this.pending()).length >= before + paths.length, `${paths.length} file(s) to attach`);
    }

    // Drag events of the browser itself, as for files dragged in from the computer.
    async drag (type: "dragEnter" | "dragOver" | "drop", [x, y]: [number, number], files: string[]) {
        await this.cdp.send("Input.dispatchDragEvent", {type, x, y, data: {items: [], files, dragOperationsMask: 1}});
    }

    async dropOn (node: DomNode, files: string[]) {
        const point = await this.centre(node);

        await this.drag("dragEnter", point, files);
        await this.drag("dragOver", point, files);
        await this.drag("drop", point, files);
    }

    async selectModel (model: string) {
        // Choosing one that isn't listed yet selects nothing.
        await this.node(and(byTag("option"), (node) => attr(node, "value") === model));
        await this.call(await this.node(byTag("select")), SET_SELECT_VALUE, model);
        await this.page.waitForTimeout(400);
    }

    async dialogButton (dialogClass: string) {
        const button = findAll(await this.node(byClass(dialogClass)), byTag("button")).at(-1);

        if (!button) throw new Error(`the ${dialogClass} has no button`);

        return button;
    }

    async dialogLabel (dialogClass: string) {
        const [dialog] = await this.nodes(byClass(dialogClass));

        if (!dialog) return "(no dialog)";

        const button = findAll(dialog, byTag("button")).at(-1);
        const shown = button ? findAll(button, (node) => node.nodeName === "SPAN" && attr(node, "class") === "") : [];

        return shown.length === 1 ? this.textOf(shown[0]) : "?";
    }

    async closeDialog (dialogClass: string) {
        await this.click(await this.dialogButton(dialogClass));
    }

    async tag (text: string | RegExp) {
        return this.withText(byClass("tag"), typeof text === "string" ? new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) : text);
    }

    async clickTag (text: string | RegExp) {
        await this.click(await this.tag(text));
    }

    async removeAttachedFilesTag () {
        const tag = await this.tag("@attached-files");
        const close = findAll(tag, byClass("close-btn"))[0];

        if (!close) throw new Error("the @attached-files tag has no ×");

        await this.click(close);
    }
}
