/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {EXTENSION_NAME, MESSAGE_TYPES} from "../../../common/constants";
import {polyfillRuntimeSendMessage} from "../../privilegedAPIs/privilegedAPIs";
import {CommandErrorResponse, CommandJobResponse} from "../../services/agenticSignalService/types";
import {
    commandFailureText,
    commandInterruptedText,
    commandLostText,
    commandReplySystemPrompt,
    commandResultsLabel,
    commandResultsMessage,
    commandRunningText,
    formatCommandResult,
    isEmptyCommandResult
} from "../../utils/agenticSignal";
import {DEFAULT_CONTEXT_WINDOW, getModelSettings} from "../../utils/llmSettings";
import {MESSAGE_TIME_NOTE} from "../../utils/messageTime";
import {resolveContextLimit} from "../../utils/modelContext";
import {ChatMessage, CommandCall, CommandMessageData, CommandResults, CommandRun} from "../../utils/types";
import {cardsOf, readableResult, withDrawnNotes} from "./cards/cardsOf";
import {CHARTS_PROMPT} from "./cards/chart";
import {ROLE, stamped, systemMessage, toConversation} from "./conversation";
import {streamReply} from "./replyStream";
import type {ChatSession} from "./session";

export type ActiveRun = {job?: string; timer?: ReturnType<typeof setTimeout>};

/** The session, and the chat box's runs keyed by their reply's message id: a run is cancelled by removing it. */
export type RunContext = ChatSession & {runs: Map<string, ActiveRun>};

type RunningResponse = Extract<CommandJobResponse, {status: "running"}>;

type Following = {messageId: string; run: CommandRun; active: ActiveRun};

const NO_ANSWER: CommandErrorResponse = {success: false, code: "no_answer", error: "The extension's background script didn't answer."};

const askAgenticSignal = (payload: CommandMessageData[keyof CommandMessageData]): Promise<CommandJobResponse> =>
    polyfillRuntimeSendMessage<CommandJobResponse | undefined>(payload)
        .then((response) => response ?? NO_ANSWER)
        .catch(() => NO_ANSWER);

const cancelJob = (job: string) => {
    void polyfillRuntimeSendMessage({type: MESSAGE_TYPES.CANCEL_COMMAND, job});
};

const isRunning = (response: CommandJobResponse): response is RunningResponse => response.success && response.status === "running";

/** The model the command was sent to, unless it's been deleted since: then the one selected. */
export const modelFor = ({latest}: RunContext, run: CommandRun) => {
    const {models, selectedModel} = latest.current;

    return run.model && (!models.length || models.some(({name}) => name === run.model)) ? run.model : selectedModel;
};

const replyToCommand = (context: RunContext, messageId: string, run: CommandRun, commandResults: CommandResults) => {
    const {chatLog, promptMessage} = context.latest.current;
    const index = chatLog.findIndex((msg) => msg.id === messageId);
    const withNotes = withDrawnNotes(commandResults.content, commandResults.cards, run.request);

    streamReply(context, [
        // How to draw only when nothing is drawn yet, or a model could draw the same chart again.
        ...systemMessage(commandReplySystemPrompt(run, commandResults.content), promptMessage, MESSAGE_TIME_NOTE, withNotes === undefined ? CHARTS_PROMPT : ""),
        ...toConversation(index === -1 ? chatLog : chatLog.slice(0, index)),
        {role: ROLE.USER, content: stamped(withNotes ?? commandResults.content, commandResults.receivedAt)}
    ], messageId, {clearInput: false, model: modelFor(context, run)});
};

const answerFromResult = (context: RunContext, messageId: string, run: CommandRun, result: unknown) => {
    const {llmSettingsMap, modelContextMap} = context.latest.current;
    const model = modelFor(context, run);
    const finishedRun: CommandRun = {command: run.command, description: run.description, request: run.request, model};
    const cards = cardsOf(result);
    const {limit} = resolveContextLimit(model, getModelSettings(llmSettingsMap, model), modelContextMap[model]);
    const commandResults: CommandResults = {
        label: commandResultsLabel(run.command),
        content: commandResultsMessage(run.command, run.request, readableResult(result), limit ?? DEFAULT_CONTEXT_WINDOW),
        receivedAt: Date.now(),
        ...(cards.length ? {cards} : {}),
    };

    if (isEmptyCommandResult(result) || !model) {
        context.setChatLog({
            text: `${EXTENSION_NAME}: ${isEmptyCommandResult(result) ? `/${run.command} finished without a result.` : formatCommandResult(readableResult(result))}`,
            messageId,
            commandRun: finishedRun,
            // Its cards are drawn from here, without a model to answer as well.
            ...(cards.length ? {commandResults} : {}),
        });
        context.setIsLLMResponding(false);

        return;
    }

    context.setChatLog({text: `${EXTENSION_NAME}: `, messageId, loading: true, commandRun: finishedRun, commandResults});

    replyToCommand(context, messageId, finishedRun, commandResults);
};

const checkAgainLater = (context: RunContext, {messageId, run, active}: Following, response: RunningResponse) => {
    if (active.job !== response.job) {
        active.job = response.job;

        context.setChatLog({
            text: `${EXTENSION_NAME}: ${commandRunningText(run.command)}`,
            messageId,
            loading: true,
            commandRun: {...run, job: response.job}
        });
    }

    active.timer = setTimeout(() => {
        void askAgenticSignal({type: MESSAGE_TYPES.CHECK_COMMAND, job: response.job})
            .then((checked) => followCommandRun(context, messageId, run, checked));
    }, response.retryAfter * 1000);
};

export const followCommandRun = (context: RunContext, messageId: string, run: CommandRun, response: CommandJobResponse): void => {
    const active = context.runs.get(messageId);

    if (!active) {
        // Cancelled meanwhile: the job it started goes too.
        if (isRunning(response)) cancelJob(response.job);

        return;
    }

    if (isRunning(response)) {
        checkAgainLater(context, {messageId, run, active}, response);

        return;
    }

    context.runs.delete(messageId);

    if (!response.success) {
        context.setChatLog({
            text: `${EXTENSION_NAME}: ${response.code === "not_found" && active.job ? commandLostText(run.command) : commandFailureText(run.command, response)}`,
            messageId
        });
        context.setIsLLMResponding(false);

        return;
    }

    answerFromResult(context, messageId, run, response.result);
};

export const startCommandRun = async (context: RunContext, {name, description, body}: CommandCall, request: string, clearInput: boolean) => {
    const run: CommandRun = {command: name, description, request, model: context.latest.current.selectedModel};
    const pendingMessageId = context.setChatLog({
        text: `${EXTENSION_NAME}: ${commandRunningText(name)}`,
        sender: EXTENSION_NAME,
        loading: true,
        commandRun: run
    });

    context.runs.set(pendingMessageId, {});
    context.pendingReplyId.current = pendingMessageId;

    const response = await askAgenticSignal({type: MESSAGE_TYPES.START_COMMAND, command: name, body});

    if (clearInput) {
        context.setMessage("");
    }

    followCommandRun(context, pendingMessageId, run, response);
};

/** Stops following a run and cancels its job; false when the message had no run. */
export const cancelCommandRun = (context: RunContext, messageId: string): boolean => {
    const active = context.runs.get(messageId);

    if (!active) return false;

    context.runs.delete(messageId);
    clearTimeout(active.timer);

    if (active.job) {
        cancelJob(active.job);
    }

    return true;
};

export const cancelAllCommandRuns = (context: RunContext) => {
    for (const messageId of [...context.runs.keys()]) {
        cancelCommandRun(context, messageId);
    }
};

const resumeRun = (context: RunContext, {id, commandRun, commandResults}: ChatMessage & {commandRun: CommandRun}) => {
    context.setIsLLMResponding(true);

    if (commandResults) {
        replyToCommand(context, id, commandRun, commandResults);

        return;
    }

    if (commandRun.job) {
        context.runs.set(id, {job: commandRun.job});
        context.pendingReplyId.current = id;
        followCommandRun(context, id, commandRun, {success: true, status: "running", job: commandRun.job, retryAfter: 0});

        return;
    }

    context.setChatLog({text: `${EXTENSION_NAME}: ${commandInterruptedText(commandRun.command)}`, messageId: id});
    context.setIsLLMResponding(false);
};

/**
 * After a reload, the runs that were in progress: a reply being written from a result is written again, a job is followed
 * again, and a run cut off before its job started says so.
 */
export const resumeCommandRuns = (context: RunContext) => {
    for (const msg of context.latest.current.chatLog) {
        if (msg.loading && msg.commandRun) resumeRun(context, {...msg, commandRun: msg.commandRun});
    }
};
