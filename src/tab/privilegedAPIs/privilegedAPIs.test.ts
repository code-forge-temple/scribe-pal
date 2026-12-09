/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it, vi} from "vitest";
import {polyfillScriptingExecuteScript} from "./privilegedAPIs";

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
