/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {EXTENSION_NAME, MESSAGE_TYPES} from "../../../common/constants";
import {polyfillRuntimeSendMessage} from "../../privilegedAPIs/privilegedAPIs";
import {latestSentFiles} from "../../utils/attachedFiles";
import {ATTACHED_TAG} from "../../utils/constants";
import {withoutStraySwitches} from "../../utils/modelSwitch";
import {AttachedFile, ChatMessage} from "../../utils/types";
import {ROLE} from "./conversation";
import {respondTo, SendContext, sendChat} from "./sendChat";

export type MessageContext = SendContext & {
    attachedFiles: AttachedFile[];
    isLLMResponding: boolean;
};

const withoutPrefix = (text: string) => text.replace(`${EXTENSION_NAME}: `, "");

export const copyMessage = (chatLog: ChatMessage[], messageId: string) => {
    const found = chatLog.find((msg) => msg.id === messageId);

    void navigator.clipboard.writeText(withoutPrefix(found?.text ?? ""));
};

export const shareMessageHistory = (chatLog: ChatMessage[], messageIndex: number) => {
    const history = chatLog
        .slice(0, messageIndex + 1)
        .filter((msg) => !msg.loading && !msg.modelSwitch)
        .map((msg) => `**${msg.sender === ROLE.USER ? "You" : EXTENSION_NAME}:**\n${withoutPrefix(msg.text)}`)
        .join("\n\n---\n\n");

    navigator.clipboard.writeText(history).then(() => {
        console.log("Message history copied to clipboard");
    }).catch((err) => {
        console.error("Failed to copy message history:", err);
    });
};

// Its @attached-files passes on the files the conversation is about, whatever is attached now.
export const runSuggestion = (context: MessageContext, suggestion: string) => {
    if (context.isLLMResponding) return;

    const files = latestSentFiles(context.latest.current.chatLog);

    if (suggestion.includes(ATTACHED_TAG) && !files) {
        context.setChatLog({text: `${EXTENSION_NAME}: No message in this chat sent files for ${ATTACHED_TAG} to pass on to the command.`, sender: EXTENSION_NAME});

        return;
    }

    void sendChat(context, suggestion, false, files ?? context.attachedFiles);
};

export const skipSuggestion = (context: SendContext, messageId: string) => {
    context.editChatLog((log) => log.map((msg) => msg.id === messageId ? {...msg, suggestionSkipped: true} : msg));
};

export const resendMessage = (context: MessageContext, messageIndex: number) => {
    const {chatLog} = context.latest.current;
    const msg = chatLog[messageIndex];

    if (!msg || msg.sender !== ROLE.USER || context.isLLMResponding) return;

    respondTo(context, chatLog.slice(0, messageIndex), msg, {resendIndex: messageIndex, clearInput: false});
};

export const deleteMessage = (context: MessageContext, messageId: string) => {
    const {chatLog} = context.latest.current;
    const isPendingReply = context.isLLMResponding && messageId === context.pendingReplyId.current;
    const cancelledRun = context.cancelCommandRun(messageId);

    // Ollama's abort stops every stream of the extension, other chat boxes' too: only for the reply in progress.
    if (isPendingReply && !cancelledRun) {
        void polyfillRuntimeSendMessage({type: MESSAGE_TYPES.ABORT_AI_RESPONSE});
    }

    if (isPendingReply || cancelledRun) {
        context.setIsLLMResponding(false);
    }

    context.releaseFilesOf(chatLog.filter((msg) => msg.id === messageId), chatLog.filter((msg) => msg.id !== messageId));
    context.editChatLog((log) => withoutStraySwitches(log.filter((msg) => msg.id !== messageId)));

    // The old count would now read high, and nothing will re-measure until the next send.
    context.setContextUsage({model: "", promptTokens: 0, replyTokens: 0});
};
