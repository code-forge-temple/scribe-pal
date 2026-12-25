/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import type {CommandErrorResponse} from "../services/agenticSignalService/types";
import type {ErrorResponse} from "../utils/types";

export type Respond = (response?: unknown) => void;

export type MessageRequest = {type: string; model?: string; structure?: unknown};

// True when the answer comes later: the channel stays open until it's sent.
export type MessageHandler = (request: MessageRequest, sender: chrome.runtime.MessageSender, respond: Respond) => true | undefined;

// A call that fails still answers, or the chat box waits until Chrome closes the channel, and the error is lost.
export const failed = (error: unknown): ErrorResponse => ({success: false, error: error instanceof Error ? error.message : String(error)});

export const commandFailed = (error: unknown): CommandErrorResponse => ({...failed(error), code: "service_worker"});

export const answerLater = (respond: Respond, result: Promise<unknown>, onError: (error: unknown) => unknown = failed): true => {
    void result.then(respond, (error: unknown) => respond(onError(error)));

    return true;
};

export const answerNow = (respond: Respond, response: unknown): true => {
    respond(response);

    return true;
};
