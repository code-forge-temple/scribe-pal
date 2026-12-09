/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {browser} from "../../../common/browser";
import {MESSAGE_TYPES} from "../../../common/constants";
import {polyfillCaptureVisibleTab} from "../../privilegedAPIs/privilegedAPIs";
import {OllamaService} from "../../services/ollamaService";
import {answerNow, MessageHandler, Respond} from "../answer";
import {actionShowChat} from "../chatInjection";

// The popup's changes reach the page through the service worker.
const toActiveTab = async (type: string) => {
    const [{id: tabId}] = await browser.tabs.query({currentWindow: true, active: true});

    if (tabId !== undefined) void browser.tabs.sendMessage(tabId, {type});
};

const passToActiveTab: MessageHandler = ({type}) => {
    void toActiveTab(type);

    return undefined;
};

const captureWindow = async (windowId: number, respond: Respond) => {
    const result = await polyfillCaptureVisibleTab(windowId);

    if (result.success) {
        respond({dataUrl: result.dataUrl});

        return;
    }

    console.error(result.error);
    respond({dataUrl: "", error: result.error});
};

export const tabHandlers: Record<string, MessageHandler> = {
    [MESSAGE_TYPES.ACTION_SHOW_CHAT]: () => {
        void actionShowChat();

        return undefined;
    },
    [MESSAGE_TYPES.ACTION_OLLAMA_HOST_UPDATED]: (request, sender, respond) => {
        OllamaService.reloadInstance();

        return passToActiveTab(request, sender, respond);
    },
    [MESSAGE_TYPES.ACTION_UPDATE_THEME]: passToActiveTab,
    [MESSAGE_TYPES.ACTION_DEFAULT_LLM_UPDATED]: passToActiveTab,
    [MESSAGE_TYPES.ACTION_AGENTIC_SIGNAL_UPDATED]: passToActiveTab,
    // The asking tab's own window, not a guessed "active" one.
    [MESSAGE_TYPES.CAPTURE_VISIBLE_TAB]: (_request, sender, respond) => {
        const windowId = sender.tab?.windowId;

        if (windowId === undefined) return answerNow(respond, {dataUrl: "", error: "No sender tab/window for capture request"});

        void captureWindow(windowId, respond);

        return true;
    },
};
