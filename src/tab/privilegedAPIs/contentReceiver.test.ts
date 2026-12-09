/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import {beforeEach, describe, expect, it, vi} from "vitest";
import type {StorageChanges} from "../utils/types";
import {PRIVILEGED_API} from "./constants";
import "./contentReceiver";

type ConnectParams = {name: string; data: unknown; onMessage: (response: unknown) => void; onDisconnect: () => void};

const mocks = vi.hoisted(() => ({
    storageGet: vi.fn<(key: string | string[], done: (items: Record<string, unknown>) => void) => void>(),
    storageSet: vi.fn<(items: Record<string, unknown>, done: () => void) => void>(),
    addListener: vi.fn<(listener: (changes: StorageChanges, areaName: string) => void) => void>(),
    removeListener: vi.fn(),
    sendMessage: vi.fn<(message: unknown, done: (response: unknown) => void) => void>(),
    post: vi.fn(),
    getTabStorage: vi.fn(async () => ({chatBoxes: {b: {chatBoxMessage: "draft"}}})),
    setTabStorage: vi.fn(async () => {}),
    runtimeConnect: vi.fn<(params: ConnectParams) => void>(),
}));

vi.mock("../../common/browser", () => ({browser: {
    storage: {local: {get: mocks.storageGet, set: mocks.storageSet}, onChanged: {addListener: mocks.addListener, removeListener: mocks.removeListener}},
    runtime: {sendMessage: mocks.sendMessage},
}}));

// A payload "encrypted" as its JSON: the receiver decrypts it before handling the request.
vi.mock("../utils/encryption", () => ({decrypt: vi.fn(async (text: string): Promise<unknown> => JSON.parse(text)), windowPostEncryptedMessage: mocks.post}));
vi.mock("../utils/storageHelper", () => ({getTabStorage: mocks.getTabStorage, setTabStorage: mocks.setTabStorage}));
vi.mock("../utils/utils", () => ({runtimeConnect: mocks.runtimeConnect}));

const posted = vi.spyOn(window, "postMessage").mockImplementation(() => undefined);

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const request = async (data: unknown, source: MessageEventSource | null = window) => {
    window.dispatchEvent(new MessageEvent("message", {data, source}));
    await settle();
};

const encrypted = (payload: unknown) => JSON.stringify(payload);

describe("the content receiver, which makes the browser calls a Firefox page can't", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("reads storage and posts the answer back encrypted", async () => {
        mocks.storageGet.mockImplementation((_key, done) => done({activeTheme: "dark"}));
        await request({type: PRIVILEGED_API.BROWSER_STORAGE_LOCAL_GET, payload: encrypted({key: "activeTheme"})});

        expect(mocks.storageGet).toHaveBeenCalledWith("activeTheme", expect.any(Function));
        expect(mocks.post).toHaveBeenCalledWith({response: {activeTheme: "dark"}, type: `${PRIVILEGED_API.BROWSER_STORAGE_LOCAL_GET}.response`, key: "activeTheme"}, "response");
    });

    it("writes storage and says when it's done", async () => {
        mocks.storageSet.mockImplementation((_items, done) => done());
        await request({type: PRIVILEGED_API.BROWSER_STORAGE_LOCAL_SET, payload: encrypted({defaultLlm: "llama"})});

        expect(mocks.storageSet).toHaveBeenCalledWith({defaultLlm: "llama"}, expect.any(Function));
        expect(posted).toHaveBeenCalledWith({type: `${PRIVILEGED_API.BROWSER_STORAGE_LOCAL_SET}.response`}, "*");
    });

    it("passes on local changes of the keys asked for, until unsubscribed", async () => {
        await request({type: PRIVILEGED_API.BROWSER_STORAGE_ON_CHANGED, payload: encrypted({key: ["tabs"]}), subscriptionId: "s1"});

        const listener = mocks.addListener.mock.calls[0][0];

        listener({tabs: {newValue: 1}, other: {newValue: 2}}, "local");
        expect(mocks.post).toHaveBeenCalledWith({response: {tabs: {newValue: 1}}, type: `${PRIVILEGED_API.BROWSER_STORAGE_ON_CHANGED}.response`, subscriptionId: "s1"}, "response");

        mocks.post.mockClear();
        listener({other: {newValue: 2}}, "local");
        listener({tabs: {newValue: 3}}, "sync");
        expect(mocks.post, "another key, or another storage area").not.toHaveBeenCalled();

        await request({type: PRIVILEGED_API.BROWSER_STORAGE_ON_CHANGED_UNSUBSCRIBE, subscriptionId: "s1"});
        expect(mocks.removeListener).toHaveBeenCalledWith(listener);
    });

    it("reads a tab's storage and posts it back encrypted", async () => {
        await request({type: PRIVILEGED_API.GET_TAB_STORAGE, payload: encrypted({tabId: 3})});

        expect(mocks.getTabStorage).toHaveBeenCalledWith(3);
        expect(mocks.post).toHaveBeenCalledWith({response: {chatBoxes: {b: {chatBoxMessage: "draft"}}}, type: `${PRIVILEGED_API.GET_TAB_STORAGE}.response`}, "response");
    });

    it("writes a tab's storage and says when it's done", async () => {
        await request({type: PRIVILEGED_API.SET_TAB_STORAGE, payload: encrypted({tabId: 3, tabContents: {chatBoxes: {}}})});

        expect(mocks.setTabStorage).toHaveBeenCalledWith(3, {chatBoxes: {}});
        expect(posted).toHaveBeenCalledWith({type: `${PRIVILEGED_API.SET_TAB_STORAGE}.response`}, "*");
    });

    it("sends a message to the service worker and posts its answer back encrypted", async () => {
        mocks.sendMessage.mockImplementation((_message, done) => done({success: true}));
        await request({type: PRIVILEGED_API.BROWSER_RUNTIME_SEND_MESSAGE, payload: encrypted({type: "fetchModels"}), requestId: "r1"});

        expect(mocks.sendMessage).toHaveBeenCalledWith({type: "fetchModels"}, expect.any(Function));
        expect(mocks.post).toHaveBeenCalledWith({response: {success: true}, type: `${PRIVILEGED_API.BROWSER_RUNTIME_SEND_MESSAGE}.response`, requestId: "r1"}, "response");
    });

    it("opens a port, posts each answer back encrypted, and says when it closes", async () => {
        await request({type: PRIVILEGED_API.BROWSER_RUNTIME_CONNECT, name: "fetchAIResponse", payload: encrypted({model: "mock"}), portId: "p1"});

        const {name, data, onMessage, onDisconnect} = mocks.runtimeConnect.mock.calls[0][0];

        expect([name, data]).toEqual(["fetchAIResponse", {model: "mock"}]);

        onMessage({reply: "hi"});
        expect(mocks.post).toHaveBeenCalledWith({response: {reply: "hi"}, type: `${PRIVILEGED_API.BROWSER_RUNTIME_CONNECT}.response`, portId: "p1"}, "response");

        onDisconnect();
        await new Promise((resolve) => setTimeout(resolve, 150));
        expect(posted).toHaveBeenCalledWith({type: `${PRIVILEGED_API.BROWSER_RUNTIME_CONNECT}.response.disconnect`, portId: "p1"}, "*");
    });

    it("ignores another window's messages, messages that aren't requests, and unknown requests", async () => {
        await request({type: PRIVILEGED_API.BROWSER_STORAGE_LOCAL_GET, payload: encrypted({key: "x"})}, null);
        await request("text");
        await request({type: "something else", payload: encrypted({})});

        expect(mocks.storageGet).not.toHaveBeenCalled();
        expect(mocks.post).not.toHaveBeenCalled();
        expect(posted).not.toHaveBeenCalled();
    });
});
