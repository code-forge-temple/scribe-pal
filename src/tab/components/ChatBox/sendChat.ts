/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import type {RefObject} from "react";
import {EXTENSION_NAME} from "../../../common/constants";
import type {useAttachedFiles} from "../../hooks/useAttachedFiles";
import type {useChatLog} from "../../hooks/useChatLog";
import {AgenticSignalCommand, FetchCommandsResponse} from "../../services/agenticSignalService/types";
import {attachmentsFor} from "../../utils/attachedFiles";
import {buildCommandBody, chatCommandsPrompt, commandUnavailableText, parseCommandMessage} from "../../utils/agenticSignal";
import {MESSAGE_TIME_NOTE} from "../../utils/messageTime";
import {rewoundTo} from "../../utils/modelSwitch";
import {AttachedFile, ChatMessage, CommandCall} from "../../utils/types";
import {CHARTS_PROMPT} from "./cards/chart";
import {formatMessage, ROLE, systemMessage, toConversation} from "./conversation";
import {streamReply} from "./replyStream";
import type {ChatSession} from "./session";

export type SendContext = ChatSession & {
    commands: AgenticSignalCommand[];
    fetchCommands: () => Promise<FetchCommandsResponse | undefined>;
    capturedText: string;
    capturedImage: string;
    editChatLog: ReturnType<typeof useChatLog>["editChatLog"];
    releaseFilesOf: ReturnType<typeof useAttachedFiles>["releaseFilesOf"];
    startCommandRun: (command: CommandCall, request: string, clearInput: boolean) => Promise<void>;
    cancelCommandRun: (messageId: string) => boolean;
    // A command missing from the list is looked up again before it's sent: a second click meanwhile mustn't send it twice.
    isSending: RefObject<boolean>;
};

type UserMessage = Pick<ChatMessage, "text" | "command" | "attachments">;

type RespondOptions = {resendIndex?: number; clearInput: boolean};

// Later messages go, their runs cancelled and their files released, and the line of a switch since is drawn again.
const rewind = (context: SendContext, resendIndex: number, sentAt: number) => {
    const {chatLog, selectedModel} = context.latest.current;

    for (let i = chatLog.length - 1; i > resendIndex; i--) {
        context.cancelCommandRun(chatLog[i].id);
    }

    context.releaseFilesOf(chatLog.slice(resendIndex + 1), chatLog.slice(0, resendIndex + 1));
    context.editChatLog((log) => rewoundTo(log, chatLog[resendIndex].id, selectedModel, sentAt));
};

const replyTo = (context: SendContext, history: ChatMessage[], userMessage: UserMessage, {sentAt, clearInput}: {sentAt: number; clearInput: boolean}) => {
    const {commands} = context;
    const {promptMessage} = context.latest.current;
    const pendingMessageId = context.setChatLog({text: `${EXTENSION_NAME}: `, sender: EXTENSION_NAME, loading: true});

    // A request that brings a system message loses the model's own (its Modelfile SYSTEM). The user's Prompt has
    // always replaced it; ScribePal's notes alone mustn't.
    streamReply(context, [
        ...systemMessage(promptMessage, commands.length ? chatCommandsPrompt(commands) : "", MESSAGE_TIME_NOTE, CHARTS_PROMPT),
        ...toConversation([...history, {sender: ROLE.USER, text: userMessage.text, sentAt, attachments: userMessage.attachments}])
    ], pendingMessageId, {clearInput, keepModelSystem: !promptMessage.trim(), commandNames: commands.map(({command}) => command)});
};

/** Shared by send and re-send: `history` is the log before the user message. */
export const respondTo = (context: SendContext, history: ChatMessage[], userMessage: UserMessage, {resendIndex, clearInput}: RespondOptions) => {
    const isResend = resendIndex !== undefined;
    const sentAt = Date.now();

    if (!isResend) {
        context.setChatLog({text: userMessage.text, sender: ROLE.USER, command: userMessage.command, sentAt, attachments: userMessage.attachments});
    }

    if (!userMessage.command && !context.latest.current.selectedModel) {
        context.setChatLog({text: `${EXTENSION_NAME}: Please select a model before ${isResend ? "resending" : "sending"} a message.`, sender: EXTENSION_NAME});

        return;
    }

    if (isResend) rewind(context, resendIndex, sentAt);

    context.setIsLLMResponding(true);

    if (userMessage.command) {
        void context.startCommandRun(userMessage.command, parseCommandMessage(userMessage.text)?.text ?? "", clearInput);

        return;
    }

    replyTo(context, history, userMessage, {sentAt, clearInput});
};

// The listed command, or after one more look (the list may predate the workflow being switched on); the answer of that look.
const findCommand = async (context: SendContext, name: string) => {
    const findListed = (list: AgenticSignalCommand[]) => list.find(({command}) => command === name);
    const listed = findListed(context.commands);
    const response = listed ? undefined : await context.fetchCommands();

    return {command: listed ?? (response?.success ? findListed(response.commands) : undefined), response};
};

const sendNow = async (context: SendContext, text: string, fromInput: boolean, files: AttachedFile[]) => {
    const {chatLog} = context.latest.current;
    const commandMessage = parseCommandMessage(text);
    const attachments = attachmentsFor(text, files);

    if (commandMessage) {
        const {command, response} = await findCommand(context, commandMessage.command);

        if (command) {
            const body = buildCommandBody(commandMessage.text, {capturedText: context.capturedText, capturedImage: context.capturedImage, attachedFiles: files});

            respondTo(context, chatLog, {text, command: {name: command.command, description: command.description, body}, attachments}, {clearInput: fromInput});

            return;
        }

        // Without Agentic Signal set up, "/..." is an ordinary message.
        if (response && !(response.success === false && response.code === "not_configured")) {
            const reason = response.success ? undefined : response.error;

            context.setChatLog({text: `${EXTENSION_NAME}: ${commandUnavailableText(commandMessage.command, reason)}`, sender: EXTENSION_NAME});

            return;
        }
    }

    const formatted = formatMessage(text, {capturedText: context.capturedText, capturedImage: context.capturedImage});

    respondTo(context, chatLog, {text: formatted, attachments}, {clearInput: fromInput});
};

export const sendChat = async (context: SendContext, text: string, fromInput: boolean, files: AttachedFile[]) => {
    if (text.trim() === "" || context.isSending.current) return;

    context.isSending.current = true;

    try {
        await sendNow(context, text, fromInput, files);
    } finally {
        context.isSending.current = false;
    }
};
