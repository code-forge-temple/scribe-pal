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

const isChatShown = async (tabId: number, chatBoxId: string) => {
    const querySelector = await polyfillScriptingExecuteScript({
        target: {tabId},
        func: (extensionName: string, chatBoxId: string) => {
            const extensionNamespace = (window as unknown as Record<string, ExtensionNamespace>)[extensionName];

            return extensionNamespace.shownChatBoxes[chatBoxId] || false;
        },
        args: [EXTENSION_NAME, chatBoxId],
    });

    return querySelector[0]?.result ?? false;
};

const showChat = async (tabId: number, chatBoxId: string) => {
    const chatIsShown = await isChatShown(tabId, chatBoxId);
    const tabStorage = await getTabStorage(tabId);
    const chatBoxesCount = Object.keys(tabStorage.chatBoxes).length;

    if (chatIsShown) return;

    await polyfillScriptingExecuteScript({
        target: {tabId},
        func: (extensionName: string, tabId: number, chatBoxId: string, chatBoxesCount: number) => {
            const extensionNamespace = (window as unknown as Record<string, ExtensionNamespace>)[extensionName];

            extensionNamespace.showChat(tabId, chatBoxId, chatBoxesCount);
            extensionNamespace.shownChatBoxes[chatBoxId] = true;
        },
        args: [EXTENSION_NAME, tabId, chatBoxId, chatBoxesCount],
    });
};

/** A new chat box in the active tab. */
export const actionShowChat = async () => {
    const [{id: tabId}] = await browser.tabs.query({currentWindow: true, active: true});

    if (!tabId) return;

    await injectScript(tabId);
    await showChat(tabId, crypto.randomUUID());
};

/** The chat boxes a page had, shown again once it has loaded. */
export const restoreChatBoxes = async (tabId: number) => {
    const chatBoxesIds = Object.keys((await getTabStorage(tabId)).chatBoxes);

    if (chatBoxesIds.length) await injectScript(tabId);

    for (const chatBoxId of chatBoxesIds) {
        await showChat(tabId, chatBoxId);
    }
};
