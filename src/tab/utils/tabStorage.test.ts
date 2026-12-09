/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it, vi} from "vitest";
import type {TabData} from "./storageHelper";
import {removeChatBoxStorage, updateChatBoxStorage} from "./tabStorage";

const storage = vi.hoisted(() => ({tab: {chatBoxes: {}} as TabData}));

vi.mock("../privilegedAPIs/privilegedAPIs", () => ({
    polyfillGetTabStorage: vi.fn(async () => structuredClone(storage.tab)),
    polyfillSetTabStorage: vi.fn(async (_tabId: number, tab: TabData) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        storage.tab = structuredClone(tab);
    }),
}));

describe("a chat box's storage", () => {
    it("writes one after another, so neither write loses the other's field", async () => {
        storage.tab = {chatBoxes: {}};

        await Promise.all([
            updateChatBoxStorage({tabId: 1, chatBoxId: "a"}, (box) => { box.log = ["hi"]; }),
            updateChatBoxStorage({tabId: 1, chatBoxId: "a"}, (box) => { box.usage = 5; }),
        ]);

        expect(storage.tab.chatBoxes.a).toEqual({log: ["hi"], usage: 5});
    });

    it("stays gone once closed, though writes for it were still on their way", async () => {
        storage.tab = {chatBoxes: {b: {log: []}, other: {log: []}}};

        await Promise.all([
            updateChatBoxStorage({tabId: 1, chatBoxId: "b"}, (box) => { box.log = ["last chunk"]; }),
            removeChatBoxStorage({tabId: 1, chatBoxId: "b"}),
            updateChatBoxStorage({tabId: 1, chatBoxId: "b"}, (box) => { box.usage = 9; }),
        ]);

        expect(Object.keys(storage.tab.chatBoxes)).toEqual(["other"]);
    });
});
