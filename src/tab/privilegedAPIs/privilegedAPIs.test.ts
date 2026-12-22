/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {MESSAGE_TYPES} from "../../common/constants";
import {polyfillRuntimeConnect, polyfillScriptingExecuteScript, polyfillSetTabStorage} from "./privilegedAPIs";

const {executeScript} = vi.hoisted(() => ({executeScript: vi.fn(async () => [true])}));

vi.mock("../../common/browser", () => ({browser: {tabs: {executeScript}}, getManifestVersion: () => 2}));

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

describe("a request that can't be sent to the content script (Firefox)", () => {
    const removeEventListener = vi.fn();

    // Without the extension's key in the page, nothing can be encrypted.
    beforeEach(() => {
        removeEventListener.mockReset();
        vi.stubGlobal("window", {addEventListener: vi.fn(), removeEventListener, postMessage: vi.fn()});
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("ends a reply with the error instead of leaving the chat waiting", async () => {
        const onMessage = vi.fn();
        const onDisconnect = vi.fn();

        polyfillRuntimeConnect({
            name: MESSAGE_TYPES.FETCH_AI_RESPONSE,
            data: {type: MESSAGE_TYPES.FETCH_AI_RESPONSE, messages: [], model: "llama3"},
            onMessage,
            onDisconnect,
        });
        await vi.waitFor(() => expect(onDisconnect).toHaveBeenCalledOnce());

        expect(onMessage).toHaveBeenCalledExactlyOnceWith({success: false, error: "Encryption key not found in extension namespace"});
        expect(removeEventListener).toHaveBeenCalledOnce();
    });

    it("fails a save, so the ones queued behind it go on", async () => {
        await expect(polyfillSetTabStorage(7, undefined)).rejects.toThrow("Encryption key not found");
    });
});
