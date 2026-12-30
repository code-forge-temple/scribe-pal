/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {EXTENSION_NAME, MESSAGE_TYPES} from "../../../common/constants";
import {polyfillRuntimeConnect} from "../../privilegedAPIs/privilegedAPIs";
import {withSuggestionBlock} from "../../utils/agenticSignal";
import {getModelSettings} from "../../utils/llmSettings";
import {withoutStamp} from "../../utils/messageTime";
import {ContextUsage, FetchAiResponse, Message} from "../../utils/types";
import type {ChatSession} from "./session";

export type StreamOptions = {
    clearInput: boolean;
    model?: string;
    keepModelSystem?: boolean;
    /** The commands the model was told it may suggest. */
    commandNames?: string[];
};

const NO_USAGE: ContextUsage = {model: "", promptTokens: 0, replyTokens: 0};

// For the context gauge; none when the model sent no counts.
const usageOf = (model: string, {promptEvalCount, evalCount}: {promptEvalCount?: number; evalCount?: number}): ContextUsage => (
    promptEvalCount !== undefined || evalCount !== undefined ? {model, promptTokens: promptEvalCount ?? 0, replyTokens: evalCount ?? 0} : NO_USAGE
);

export const streamReply = (session: ChatSession, conversation: Message[], pendingMessageId: string, options: StreamOptions) => {
    const {latest, pendingReplyId, setChatLog, setIsLLMResponding, setMessage, setContextUsage} = session;
    const {clearInput, model = latest.current.selectedModel, keepModelSystem = false, commandNames = []} = options;
    const {think, temperature, contextWindow} = getModelSettings(latest.current.llmSettingsMap, model);

    pendingReplyId.current = pendingMessageId;

    // The port closing before a final chunk is a silent failure otherwise — the service
    // worker being torn down mid-request (a slow model load will do it) looks identical
    // to the model simply never answering.
    let settled = false;

    const onPart = (response: FetchAiResponse) => {
        if ("error" in response) {
            settled = true;
            setChatLog({text: `${EXTENSION_NAME}: Sorry, there was an error: ${response.error}`, messageId: pendingMessageId});
            setIsLLMResponding(false);
        } else {
            const reply = withoutStamp(response.reply, response.final);
            const text = response.final ? withSuggestionBlock(reply, commandNames) : reply;

            setChatLog({text, thinking: response.thinking, messageId: pendingMessageId}, response.final === true);

            if (response.final) {
                settled = true;
                setIsLLMResponding(false);
                setContextUsage(usageOf(model, response));
            }
        }

        if (clearInput) {
            setMessage("");
        }
    };

    session.stopReply.current = polyfillRuntimeConnect({
        name: MESSAGE_TYPES.FETCH_AI_RESPONSE,
        data: {
            type: MESSAGE_TYPES.FETCH_AI_RESPONSE,
            messages: conversation,
            model,
            ...(think !== undefined ? {think} : {}),
            ...(temperature !== undefined ? {temperature} : {}),
            ...(contextWindow !== undefined ? {contextWindow} : {}),
            ...(keepModelSystem ? {keepModelSystem} : {}),
        },
        onMessage: onPart,
        onDisconnect: () => {
            if (settled) return;

            setChatLog({
                text: `${EXTENSION_NAME}: The connection closed before a response arrived.`
                    + " A slow model load can outlast the service worker — try again, or lower the model's context size.",
                messageId: pendingMessageId,
            });
            setIsLLMResponding(false);
        },
    });
};
