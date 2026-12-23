/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {browser} from "../../common/browser";
import {MESSAGE_TYPES} from "../../common/constants";
import {OllamaService} from "../services/ollamaService";
import {isFetchAiResponseMessageData, isFetchModelMessageData, MessageData} from "../utils/types";

const KEEP_ALIVE_MS = 20000;

// Each part goes out as it arrives; an error goes out as the last part, and the port closes either way.
const streamTo = async (port: chrome.runtime.Port, parts: () => AsyncIterable<unknown>, signal?: AbortSignal) => {
    // A closed port refuses a part that was already on its way.
    const post = (part: unknown) => { if (!signal?.aborted) port.postMessage(part); };

    try {
        for await (const part of parts()) {
            post(part);
        }
    } catch (error) {
        post({error: error instanceof Error ? error.message : String(error)});
    } finally {
        port.disconnect();
    }
};

type ReplyRequest = MessageData[typeof MESSAGE_TYPES.FETCH_AI_RESPONSE];

const streamReply = async (port: chrome.runtime.Port, {messages, model, think, temperature, contextWindow, keepModelSystem}: ReplyRequest) => {
    const stop = new AbortController();

    // Nobody reads the reply any more: its page was reloaded or left, its chat box closed, or its message deleted.
    port.onDisconnect.addListener(() => stop.abort());

    // Chrome stops the worker 30 s after its last event or extension API call, even mid-fetch, and Ollama
    // can take longer than that to send its first token (loading a model, reading an image).
    const keepAlive = setInterval(() => { void browser.runtime.getPlatformInfo(); }, KEEP_ALIVE_MS);

    try {
        await streamTo(
            port,
            () => OllamaService.getInstance().fetchAIResponse(messages, model, {think, temperature, contextWindow, keepModelSystem}, stop.signal),
            stop.signal
        );
    } finally {
        clearInterval(keepAlive);
        console.log("Port disconnected");
    }
};

export const onConnect = (port: chrome.runtime.Port) => {
    if (port.name === MESSAGE_TYPES.FETCH_AI_RESPONSE) {
        port.onMessage.addListener((data: unknown) => {
            if (isFetchAiResponseMessageData(data)) void streamReply(port, data);
        });
    } else if (port.name === MESSAGE_TYPES.FETCH_MODEL) {
        port.onMessage.addListener((data: unknown) => {
            if (isFetchModelMessageData(data)) void streamTo(port, () => OllamaService.getInstance().pullModel(data.model));
        });
    }
};
