/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {browser} from "../../common/browser";
import {EXTENSION_NAME} from "../../common/constants";
import {polyfillScriptingExecuteScript} from "../privilegedAPIs/privilegedAPIs";
import {getTabStorage} from "../utils/storageHelper";
import type {ExtensionNamespace} from "../utils/types";

// The functions below run in the tab, from their source: they can use only what they're given.
const isScriptInjected = async (tabId: number) => {
    const injectionResults = await polyfillScriptingExecuteScript({
        target: {tabId},
        func: (extensionName: string) => Boolean((window as any)[extensionName]),
        args: [EXTENSION_NAME],
    });

    return injectionResults[0]?.result;
};

const injectScript = async (tabId: number) => {
    if (await isScriptInjected(tabId)) return;

    await polyfillScriptingExecuteScript({
        target: {tabId},
        files: ["injectedScript.js"],
    });
};

// Whether it's shown already is checked in the same step that draws it. Asked beforehand, two page loads that finished close
// together were both told that it wasn't, and each drew the chat box: one copy on the other, saving over each other's messages.
const showChat = async (tabId: number, chatBoxId: string) => {
    const tabStorage = await getTabStorage(tabId);
    const chatBoxesCount = Object.keys(tabStorage.chatBoxes).length;

    await polyfillScriptingExecuteScript({
        target: {tabId},
        func: (extensionName: string, tabId: number, chatBoxId: string, chatBoxesCount: number) => {
            const extensionNamespace = (window as unknown as Record<string, ExtensionNamespace>)[extensionName];

            if (extensionNamespace.shownChatBoxes[chatBoxId]) return;

            extensionNamespace.showChat(tabId, chatBoxId, chatBoxesCount);
            extensionNamespace.shownChatBoxes[chatBoxId] = true;
        },
        args: [EXTENSION_NAME, tabId, chatBoxId, chatBoxesCount],
    });
};

export const actionShowChat = async () => {
    const [{id: tabId}] = await browser.tabs.query({currentWindow: true, active: true});

    if (!tabId) return;

    await injectScript(tabId);
    await showChat(tabId, crypto.randomUUID());
};

export const restoreChatBoxes = async (tabId: number) => {
    const chatBoxesIds = Object.keys((await getTabStorage(tabId)).chatBoxes);

    if (chatBoxesIds.length) await injectScript(tabId);

    for (const chatBoxId of chatBoxesIds) {
        await showChat(tabId, chatBoxId);
    }
};
