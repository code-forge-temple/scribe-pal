/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {beforeEach, describe, expect, it, vi} from "vitest";
import {MESSAGE_TYPES} from "../../common/constants";
import type {StorageChanges} from "../utils/types";
import {polyfillGetTabStorage, polyfillRuntimeConnect, polyfillScriptingExecuteScript, polyfillSetTabStorage, polyfillStorageOnChanged} from "./privilegedAPIs";

const mocks = vi.hoisted(() => ({
    executeScript: vi.fn(async () => [true]),
    connect: vi.fn(),
    addListener: vi.fn<(listener: (changes: StorageChanges, areaName: string) => void) => void>(),
    removeListener: vi.fn(),
    stored: {} as Record<string, unknown>,
}));

const {executeScript} = mocks;

vi.mock("../../common/browser", () => ({
    browser: {
        tabs: {executeScript: mocks.executeScript},
        runtime: {connect: mocks.connect},
        storage: {onChanged: {addListener: mocks.addListener, removeListener: mocks.removeListener}, local: {
            get: async () => structuredClone(mocks.stored),
            set: async (items: Record<string, unknown>) => { Object.assign(mocks.stored, items); },
        }},
    },
}));

describe("running a script in a tab without the scripting API (Firefox)", () => {
    it("answers in scripting.executeScript's shape, so callers read each frame's result", async () => {
        const results = await polyfillScriptingExecuteScript({target: {tabId: 7}, func: (name: string) => Boolean(name), args: ["ScribePal"]});

        expect(results).toEqual([{documentId: "", frameId: 0, result: true}]);
        expect(executeScript).toHaveBeenCalledWith(7, {code: "((name) => Boolean(name))(\"ScribePal\");"});
    });

    it("answers with the last file's results when it injects files", async () => {
        const results = await polyfillScriptingExecuteScript({target: {tabId: 7}, files: ["a.js", "b.js"]});

        expect(results).toEqual([{documentId: "", frameId: 0, result: true}]);
        expect(executeScript).toHaveBeenLastCalledWith(7, {file: "b.js"});
    });
});

describe("the chat box's calls in Firefox (Manifest V2)", () => {
    const postMessage = vi.fn();

    // The page can read whatever is posted to its window.
    beforeEach(() => {
        vi.stubGlobal("window", {postMessage, addEventListener: vi.fn(), removeEventListener: vi.fn()});

        return () => vi.unstubAllGlobals();
    });

    it("saves and loads a tab's chat boxes, and posts nothing to the page", async () => {
        const contents = {chatBoxes: {b1: {chatBoxMessage: "draft"}}};

        await polyfillSetTabStorage(7, contents);

        expect(await polyfillGetTabStorage(7)).toEqual(contents);
        expect(postMessage).not.toHaveBeenCalled();
    });

    it("asks the model through a port of its own, and posts nothing to the page", () => {
        const port = {
            postMessage: vi.fn(),
            disconnect: vi.fn(),
            onMessage: {addListener: vi.fn<(listener: (response: unknown) => void) => void>(), removeListener: vi.fn()},
            onDisconnect: {addListener: vi.fn<(listener: () => void) => void>()},
        };
        const data = {type: MESSAGE_TYPES.FETCH_AI_RESPONSE, messages: [{role: "user", content: "hi"}], model: "llama3"};
        const onMessage = vi.fn();
        const onDisconnect = vi.fn();

        mocks.connect.mockReturnValue(port);
        polyfillRuntimeConnect({name: MESSAGE_TYPES.FETCH_AI_RESPONSE, data, onMessage, onDisconnect});
        port.onMessage.addListener.mock.calls[0][0]({success: true, reply: "hello", final: true});
        port.onDisconnect.addListener.mock.calls[0][0]();

        expect(mocks.connect).toHaveBeenCalledWith({name: MESSAGE_TYPES.FETCH_AI_RESPONSE});
        expect(port.postMessage).toHaveBeenCalledWith(data);
        expect(onMessage).toHaveBeenCalledWith({success: true, reply: "hello", final: true});
        expect(onDisconnect).toHaveBeenCalledOnce();
        expect(postMessage).not.toHaveBeenCalled();
    });
});

describe("listening for stored settings", () => {
    it("tells only about the keys asked for, in local storage, until unsubscribed", () => {
        const heard = vi.fn();
        const unsubscribe = polyfillStorageOnChanged(["activeTheme", "llmSettings"], heard);
        const [listener] = mocks.addListener.mock.calls[0];

        listener({activeTheme: {newValue: "dark"}, tabs: {newValue: {}}}, "local");
        listener({tabs: {newValue: {}}}, "local");
        listener({activeTheme: {newValue: "light"}}, "sync");

        expect(heard).toHaveBeenCalledExactlyOnceWith({activeTheme: {newValue: "dark"}});

        unsubscribe();
        expect(mocks.removeListener).toHaveBeenCalledWith(listener);
    });
});
