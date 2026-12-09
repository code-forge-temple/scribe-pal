/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {OllamaService} from "./services/ollamaService";
import {EXTENSION_NAME, MESSAGE_TYPES} from "../common/constants";
import {getTabStorage, setTabStorage} from "./utils/storageHelper";
import {browser} from "../common/browser";
import {polyfillCaptureVisibleTab, polyfillScriptingExecuteScript} from "./privilegedAPIs/privilegedAPIs";
import {
    isDeleteAttachedFilesMessageData,
    isFetchAiResponseMessageData,
    isFetchModelMessageData,
    isJobMessageData,
    isReadAttachedFileMessageData,
    isStartCommandMessageData,
    isStoreAttachedFileMessageData
} from "./utils/types";
import type {ErrorResponse, ExtensionNamespace} from "./utils/types";
import {AgenticSignalService} from "./services/agenticSignalService";
import {CommandErrorResponse, CommandJobResponse} from "./services/agenticSignalService/types";
import {
    commandBodyWithFiles,
    deleteAttachedFiles,
    deleteTabAttachedFiles,
    readAttachedFileResponse,
    storeAttachedFile
} from "./services/attachedFileStore";


const KEEP_ALIVE_MS = 20000;

// A call that fails still answers, or the chat box waits until Chrome closes the channel, and the error is lost.
const failed = (error: unknown): ErrorResponse => ({success: false, error: error instanceof Error ? error.message : String(error)});

const commandFailed = (error: unknown): CommandErrorResponse => ({...failed(error), code: "service_worker"});

type MessageRequest = {
    type: string;
    messages?: { role: string; content: string }[];
    model?: string;
    theme?: string;
}

browser.runtime.onMessage.addListener((
    request: MessageRequest,
    sender: chrome.runtime.MessageSender,
    responseCallback: (response?: unknown) => void
) => {
    switch (request.type) {
        case MESSAGE_TYPES.ACTION_SHOW_CHAT:
            void actionShowChat();

            break;

        case MESSAGE_TYPES.ACTION_OLLAMA_HOST_UPDATED:
            void (async () => {
                const [{id: tabId}] = await browser.tabs.query({currentWindow: true, active: true});

                OllamaService.reloadInstance();

                if (tabId !== undefined) void browser.tabs.sendMessage(tabId, {type: MESSAGE_TYPES.ACTION_OLLAMA_HOST_UPDATED});
            })();

            break;

        case MESSAGE_TYPES.ACTION_UPDATE_THEME:
        case MESSAGE_TYPES.ACTION_DEFAULT_LLM_UPDATED:
        case MESSAGE_TYPES.ACTION_AGENTIC_SIGNAL_UPDATED:
            void (async () => {
                const [{id: tabId}] = await browser.tabs.query({currentWindow: true, active: true});

                if (tabId !== undefined) void browser.tabs.sendMessage(tabId, {type: request.type});
            })();

            break;

        case MESSAGE_TYPES.FETCH_MODELS:
            void OllamaService.getInstance()
                .fetchModels()
                .then(responseCallback, (error: unknown) => responseCallback(failed(error)));

            return true;

        case MESSAGE_TYPES.DELETE_MODEL:
            if (request.model) {
                void OllamaService.getInstance()
                    .deleteModel(request.model)
                    .then(responseCallback, (error: unknown) => responseCallback(failed(error)));
            } else {
                responseCallback({error: "No model provided"});
            }

            return true;

        case MESSAGE_TYPES.FETCH_MODEL_CONTEXT_LENGTH:
            if (request.model) {
                void OllamaService.getInstance()
                    .fetchModelContextLength(request.model)
                    .then(responseCallback, (error: unknown) => responseCallback(failed(error)));
            } else {
                responseCallback({success: false, error: "No model provided"});
            }

            return true;

        case MESSAGE_TYPES.ABORT_AI_RESPONSE:
            void OllamaService.getInstance()
                .abortAIResponse()
                .then(responseCallback, (error: unknown) => responseCallback(failed(error)));

            return true;

        case MESSAGE_TYPES.FETCH_COMMANDS:
            void AgenticSignalService.getInstance()
                .fetchCommands()
                .then(responseCallback, (error: unknown) => responseCallback(commandFailed(error)));

            return true;

        case MESSAGE_TYPES.START_COMMAND:
            if (isStartCommandMessageData(request)) {
                void commandBodyWithFiles(request.body)
                    .then((body): Promise<CommandJobResponse> | CommandJobResponse => ("missing" in body
                        ? {success: false, code: "file_missing", error: `${body.missing} is no longer stored. Attach it again, then re-send.`}
                        : AgenticSignalService.getInstance().startCommand(request.command, body)))
                    .catch((error): CommandJobResponse => ({success: false, code: "file_unreadable", error: error instanceof Error ? error.message : String(error)}))
                    .then(responseCallback);
            } else {
                responseCallback({success: false, code: "bad_request", error: "No command or body provided"});
            }

            return true;

        case MESSAGE_TYPES.CHECK_COMMAND:
            if (isJobMessageData(request)) {
                void AgenticSignalService.getInstance()
                    .checkCommand(request.job)
                    .then(responseCallback, (error: unknown) => responseCallback(commandFailed(error)));
            } else {
                responseCallback({success: false, code: "bad_request", error: "No job provided"});
            }

            return true;

        case MESSAGE_TYPES.CANCEL_COMMAND:
            if (isJobMessageData(request)) {
                void AgenticSignalService.getInstance()
                    .cancelCommand(request.job)
                    .then(responseCallback, (error: unknown) => responseCallback(commandFailed(error)));
            } else {
                responseCallback({success: false, code: "bad_request", error: "No job provided"});
            }

            return true;

        case MESSAGE_TYPES.STORE_ATTACHED_FILE:
            if (isStoreAttachedFileMessageData(request)) {
                void storeAttachedFile(request.base64).then(responseCallback, (error: unknown) => responseCallback(failed(error)));
            } else {
                responseCallback({success: false, error: "No file provided"});
            }

            return true;

        case MESSAGE_TYPES.READ_ATTACHED_FILE:
            if (isReadAttachedFileMessageData(request)) {
                void readAttachedFileResponse(request.id).then(responseCallback, (error: unknown) => responseCallback(failed(error)));
            } else {
                responseCallback({success: false, error: "No file id provided"});
            }

            return true;

        case MESSAGE_TYPES.DELETE_ATTACHED_FILES:
            if (isDeleteAttachedFilesMessageData(request)) {
                void deleteAttachedFiles(request.ids).then(() => responseCallback({success: true}), (error: unknown) => responseCallback(failed(error)));
            } else {
                responseCallback({success: false, error: "No file ids provided"});
            }

            return true;

        case MESSAGE_TYPES.CAPTURE_VISIBLE_TAB: {
            // Use the requesting tab's own window, not a guessed "active" one.
            const windowId = sender.tab?.windowId;

            if (windowId === undefined) {
                responseCallback({dataUrl: "", error: "No sender tab/window for capture request"});

                return true;
            }

            void polyfillCaptureVisibleTab(windowId).then((result) => {
                if (result.success) {
                    responseCallback({dataUrl: result.dataUrl});
                } else {
                    console.error(result.error);
                    responseCallback({dataUrl: "", error: result.error});
                }
            });

            return true;
        }

        default:
            console.error("Unknown request type:", request.type);

            responseCallback({error: "Unknown request type."});

            break;
    }
});

browser.runtime.onConnect.addListener((port: any) => {
    if (port.name === MESSAGE_TYPES.FETCH_AI_RESPONSE) {
        port.onMessage.addListener(async (data: unknown) => {
            if (isFetchAiResponseMessageData(data)) {
                // Chrome stops the worker 30 s after its last event or extension API call, even mid-fetch, and Ollama
                // can take longer than that to send its first token (loading a model, reading an image).
                const keepAlive = setInterval(() => { void browser.runtime.getPlatformInfo(); }, KEEP_ALIVE_MS);

                try {
                    const stream = OllamaService.getInstance().fetchAIResponse(
                        data.messages,
                        data.model,
                        {think: data.think, temperature: data.temperature, contextWindow: data.contextWindow, keepModelSystem: data.keepModelSystem}
                    );

                    for await (const part of stream) {
                        port.postMessage(part);
                    }
                } catch (error) {
                    port.postMessage({
                        error: error instanceof Error ? error.message : String(error)
                    });
                } finally {
                    clearInterval(keepAlive);
                    port.disconnect();
                    console.log("Port disconnected");
                }
            }
        });
    } else if (port.name === MESSAGE_TYPES.FETCH_MODEL) {
        port.onMessage.addListener(async (data: unknown) => {
            if (isFetchModelMessageData(data)) {
                try {
                    const stream = OllamaService.getInstance().pullModel(data.model);

                    for await (const part of stream) {
                        port.postMessage(part);
                    }
                } catch (error) {
                    port.postMessage({
                        error: error instanceof Error ? error.message : String(error),
                    });
                } finally {
                    port.disconnect();
                }
            }
        });
    }
});

browser.webNavigation.onCompleted.addListener(
    ({tabId, frameId}: { tabId: number; frameId: number }) => {
        if (frameId !== 0) return;

        void (async () => {
            const tabStorage = await getTabStorage(tabId);
            const chatBoxesIds = Object.keys(tabStorage.chatBoxes);

            if (chatBoxesIds.length && !(await isScriptInjected(tabId))) {
                await polyfillScriptingExecuteScript({
                    target: {tabId},
                    files: ["injectedScript.js"],
                });
            }

            for (const chatBoxId of chatBoxesIds) {
                await showChat(tabId, chatBoxId);
            }
        })();
    },
    {url: [{urlMatches: ".*"}]}
);

browser.tabs.onRemoved.addListener((tabId: number) => {
    void (async () => {
        try {
            await deleteTabAttachedFiles(tabId);
        } finally {
            await setTabStorage(tabId, undefined);
        }
    })();
});

browser.commands.onCommand.addListener((command:string) => {
    if (command === "show-chat") {
        void actionShowChat();
    }
});

const isScriptInjected = async (tabId: number) => {
    const injectionResults = await polyfillScriptingExecuteScript({
        target: {tabId},
        func: (extensionName: string) => Boolean((window as any)[extensionName]),
        args: [EXTENSION_NAME],
    });

    return injectionResults[0]?.result;
}

const isChatShown = async (tabId: number, chatBoxId: string) => {
    const querySelector = await polyfillScriptingExecuteScript({
        target: {tabId},
        func: (extensionName: string, chatBoxId: string) => {
            const extensionNamespace = (window as unknown as Record<string, ExtensionNamespace>)[extensionName];

            return extensionNamespace.shownChatBoxes[chatBoxId] || false;
        },
        args: [EXTENSION_NAME, chatBoxId],
    });
    const chatIsShown = querySelector[0]?.result ?? false;

    return chatIsShown;
}

const actionShowChat = async () => {
    const [{id: tabId}] = await browser.tabs.query({currentWindow: true, active: true});
    const chatBoxId = crypto.randomUUID();

    if (!tabId) return;

    if (!(await isScriptInjected(tabId))) {
        await polyfillScriptingExecuteScript({
            target: {tabId},
            files: ["injectedScript.js"],
        });
    }

    await showChat(tabId, chatBoxId);
}

const showChat = async (tabId: number, chatBoxId: string) => {
    const chatIsShown = await isChatShown(tabId, chatBoxId);
    const tabStorage = await getTabStorage(tabId);
    const chatBoxesCount = Object.keys(tabStorage.chatBoxes).length;

    if (!chatIsShown) {
        await polyfillScriptingExecuteScript({
            target: {tabId},
            func: (extensionName: string, tabId: number, chatBoxId: string, chatBoxesCount: number) => {
                const extensionNamespace = (window as unknown as Record<string, ExtensionNamespace>)[extensionName];

                extensionNamespace.showChat(tabId, chatBoxId, chatBoxesCount);

                extensionNamespace.shownChatBoxes[chatBoxId] = true;

            },
            args: [EXTENSION_NAME, tabId, chatBoxId, chatBoxesCount],
        });
    }
}