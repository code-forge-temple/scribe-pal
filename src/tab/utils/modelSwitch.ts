/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {ChatMessage} from "./types";
import {generateUniqueId} from "./utils";

export const NOTICE_SENDER = "notice";

export const withModelSwitch = (log: ChatMessage[], model: string, previousModel: string): ChatMessage[] => {
    const last = log[log.length - 1];

    if (!last) return log;

    if (!last.modelSwitch) {
        return [...log, {id: generateUniqueId(), sender: NOTICE_SENDER, text: "", modelSwitch: {model, previousModel}}];
    }

    const rest = log.slice(0, -1);

    return model === last.modelSwitch.previousModel ? rest : [...rest, {...last, modelSwitch: {...last.modelSwitch, model}}];
};

export const rewoundTo = (log: ChatMessage[], id: string, model: string, sentAt: number): ChatMessage[] => {
    const index = log.findIndex((msg) => msg.id === id);

    if (index === -1) return log;

    const history = log.slice(0, index);
    const firstSwitch = log.slice(index + 1).find((msg) => msg.modelSwitch)?.modelSwitch;
    const kept = firstSwitch && model && firstSwitch.previousModel !== model
        ? withModelSwitch(history, model, firstSwitch.previousModel)
        : history;

    return [...kept, {...log[index], sentAt}];
};

export const withoutStraySwitches = (log: ChatMessage[]): ChatMessage[] => log.reduce<ChatMessage[]>((kept, msg) => {
    if (!msg.modelSwitch) return [...kept, msg];

    const last = kept[kept.length - 1];

    if (!last) return kept;

    if (!last.modelSwitch) return [...kept, msg];

    const rest = kept.slice(0, -1);
    const {previousModel} = last.modelSwitch;

    return msg.modelSwitch.model === previousModel ? rest : [...rest, {...msg, modelSwitch: {model: msg.modelSwitch.model, previousModel}}];
}, []);

// Not just the next message: ScribePal's own notices (a failed model fetch, an unavailable command) say nothing
// about whether the user moved on, or a reply finished.
export const nextUserMessages = (log: ChatMessage[]): (ChatMessage | undefined)[] => {
    const next: (ChatMessage | undefined)[] = [];
    let after: ChatMessage | undefined;

    for (let i = log.length - 1; i >= 0; i--) {
        next[i] = after;

        if (log[i].sender === "user") after = log[i];
    }

    return next;
};
