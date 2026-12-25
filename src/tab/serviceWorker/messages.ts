/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {MessageHandler, MessageRequest, Respond} from "./answer";
import {agenticSignalHandlers} from "./handlers/agenticSignal";
import {attachedFileHandlers} from "./handlers/attachedFiles";
import {mapHandlers} from "./handlers/maps";
import {ollamaHandlers} from "./handlers/ollama";
import {structureHandlers} from "./handlers/structures";
import {tabHandlers} from "./handlers/tabs";

const handlers: Record<string, MessageHandler> = {...tabHandlers, ...ollamaHandlers, ...agenticSignalHandlers, ...attachedFileHandlers, ...structureHandlers, ...mapHandlers};

export const onMessage = (request: MessageRequest, sender: chrome.runtime.MessageSender, respond: Respond) => {
    // Own keys only: `in` would take "toString" for a message type.
    if (Object.hasOwn(handlers, request.type)) return handlers[request.type](request, sender, respond);

    console.error("Unknown request type:", request.type);
    respond({error: "Unknown request type."});

    return undefined;
};
