/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {browser} from "../../common/browser";
import {deleteTabAttachedFiles} from "../services/attachedFileStore";
import {setTabStorage} from "../utils/storageHelper";
import {actionShowChat, restoreChatBoxes} from "./chatInjection";
import {onMessage} from "./messages";
import {onConnect} from "./ports";

const forgetTab = async (tabId: number) => {
    try {
        await deleteTabAttachedFiles(tabId);
    } finally {
        await setTabStorage(tabId, undefined);
    }
};

browser.runtime.onMessage.addListener(onMessage);
browser.runtime.onConnect.addListener(onConnect);

browser.webNavigation.onCompleted.addListener(
    ({tabId, frameId}: {tabId: number; frameId: number}) => {
        if (frameId === 0) void restoreChatBoxes(tabId);
    },
    {url: [{urlMatches: ".*"}]}
);

browser.tabs.onRemoved.addListener((tabId: number) => {
    void forgetTab(tabId);
});

browser.commands.onCommand.addListener((command: string) => {
    if (command === "show-chat") void actionShowChat();
});
