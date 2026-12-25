/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {MESSAGE_TYPES} from "../../common/constants";
import {THINK_LEVELS, ThinkSetting} from "./llmSettings";

export type ChatMessage = {
    id: string;
    sender: string;
    text: string;
    loading?: boolean;
    thinking?: string;
    // The text can't be turned back into a body: its `@` items were whatever was stored when it was sent.
    command?: CommandCall;
    commandRun?: CommandRun;
    commandResults?: CommandResults;
    sentAt?: number;
    modelSwitch?: ModelSwitch;
    suggestionSkipped?: boolean;
    attachments?: AttachedFile[];
}

export type ModelSwitch = {
    model: string;
    previousModel: string;
}

export type FileKind = "text" | "image" | "binary";

export type AttachedFile = {
    id: string;
    name: string;
    mimeType: string;
    size: number;
    kind: FileKind;
}

export type CommandFile = {name: string; base64: string; mimeType?: string};

export type StoredCommandFile = {name: string; mimeType?: string; fileId: string};

export type CommandBody = {
    type: "markdown-and-files";
    value: {
        text: string;
        files: CommandFile[];
    };
}

export type ChatCommandBody = {
    type: "markdown-and-files";
    value: {
        text: string;
        files: (CommandFile | StoredCommandFile)[];
    };
}

export type CommandCall = {
    name: string;
    description: string;
    body: ChatCommandBody;
}

export type CommandRun = {
    command: string;
    description: string;
    request: string;
    job?: string;
    // Answers the result even if another is selected by then: a switch made during the run is drawn after it.
    model?: string;
}

/** A part of a command's result that its workflow marks to be drawn. */
export type ResultCard = {card: string; data: unknown};

export type CommandResults = {
    label: string;
    content: string;
    receivedAt?: number;
    cards?: ResultCard[];
}

export type ChatDialog = "capturedText" | "capturedImage" | "attachedFiles" | "attachmentViewer" | "largeCard" | "prompt" | "modelSettings" | "newModel";

export type ChatBoxIds = {
    tabId: number;
    chatBoxId: string;
}

export type ErrorResponse = {
    success: false;
    error: string;
}

export type ExtensionNamespace = {
    showChat: (tabId: number, chatBoxId: string, coordsOffset: number) => void;
    shownChatBoxes: Record<string, boolean>;
}

export type Message = {
    role: string;
    content: string;
    images?: string[];
    files?: AttachedFile[];
};

export type FetchModelResponse =
    | {success: true; reply: number}
    | ErrorResponse;

export type FetchAiResponse =
    | {success: true; reply: string; final: boolean; thinking?: string; promptEvalCount?: number; evalCount?: number}
    | ErrorResponse;

// Tagged with the model that produced it: counts aren't comparable across tokenizers, so a
// reading is only meaningful while that model stays selected.
export type ContextUsage = {
    model: string;
    promptTokens: number;
    replyTokens: number;
}

export type MessageData = {
    [MESSAGE_TYPES.FETCH_MODEL]: {
        type: typeof MESSAGE_TYPES.FETCH_MODEL;
        model: string;
    };
    [MESSAGE_TYPES.FETCH_AI_RESPONSE]: {
        type: typeof MESSAGE_TYPES.FETCH_AI_RESPONSE;
        messages: Message[];
        model: string;
        think?: ThinkSetting;
        temperature?: number;
        contextWindow?: number;
        keepModelSystem?: boolean;
    };
}

const FILE_KINDS: readonly string[] = ["text", "image", "binary"] satisfies FileKind[];

export const isAttachedFile = (file: unknown): file is AttachedFile => {
    if (typeof file !== "object" || file === null) return false;

    const {id, name, mimeType, size, kind} = file as Partial<Record<keyof AttachedFile, unknown>>;

    return typeof id === "string" && typeof name === "string" && typeof mimeType === "string"
        && typeof size === "number" && typeof kind === "string" && FILE_KINDS.includes(kind);
};

const isMessages = (messages: unknown): messages is Message[] => {
    if (!Array.isArray(messages)) return false;

    if (messages.some((message: unknown) => {
        if (typeof message !== "object" || message === null) return true;

        if (!("role" in message) || typeof message["role"] !== "string") return true;

        if (!("content" in message) || typeof message["content"] !== "string") return true;

        if ("files" in message && (!Array.isArray(message["files"]) || !message["files"].every(isAttachedFile))) return true;

        return false;
    })) return false;

    return true;
}

export const isFetchModelMessageData = (data: unknown): data is MessageData[typeof MESSAGE_TYPES.FETCH_MODEL] => {
    if(typeof data !== "object" || data === null) return false;

    if(!("type" in data) || data["type"] !== MESSAGE_TYPES.FETCH_MODEL) return false;

    if(!("model" in data) || typeof data["model"] !== "string") return false;

    return true;
}

export const isFetchAiResponseMessageData = (data: unknown): data is MessageData[typeof MESSAGE_TYPES.FETCH_AI_RESPONSE] => {
    if(typeof data !== "object" || data === null) return false;

    if(!("type" in data) || data["type"] !== MESSAGE_TYPES.FETCH_AI_RESPONSE) return false;

    if(!("model" in data) || typeof data["model"] !== "string") return false;

    if(!("messages" in data) || !isMessages(data["messages"])) return false;

    if("think" in data) {
        const {think} = data as {think?: unknown};
        const isLevel = typeof think === "string" && (THINK_LEVELS as readonly string[]).includes(think);

        if (typeof think !== "boolean" && !isLevel) return false;
    }

    if("temperature" in data && typeof (data as {temperature?: unknown})["temperature"] !== "number") return false;

    if("contextWindow" in data && typeof (data as {contextWindow?: unknown})["contextWindow"] !== "number") return false;

    if("keepModelSystem" in data && typeof (data as {keepModelSystem?: unknown})["keepModelSystem"] !== "boolean") return false;

    return true;
}

// One-shot requests, so not in MessageData: its keys are the port names.
export type CommandMessageData = {
    [MESSAGE_TYPES.START_COMMAND]: {
        type: typeof MESSAGE_TYPES.START_COMMAND;
        command: string;
        body: ChatCommandBody;
    };
    [MESSAGE_TYPES.CHECK_COMMAND]: {
        type: typeof MESSAGE_TYPES.CHECK_COMMAND;
        job: string;
    };
    [MESSAGE_TYPES.CANCEL_COMMAND]: {
        type: typeof MESSAGE_TYPES.CANCEL_COMMAND;
        job: string;
    };
}

const isChatCommandFile = (file: unknown): file is CommandFile | StoredCommandFile => {
    if (typeof file !== "object" || file === null) return false;

    const {name, base64, fileId} = file as {name?: unknown; base64?: unknown; fileId?: unknown};

    return typeof name === "string" && (typeof base64 === "string" || typeof fileId === "string");
}

const isChatCommandBody = (body: unknown): body is ChatCommandBody => {
    if (typeof body !== "object" || body === null) return false;

    if (!("type" in body) || body["type"] !== "markdown-and-files") return false;

    if (!("value" in body) || typeof body["value"] !== "object" || body["value"] === null) return false;

    const {text, files} = body["value"] as {text?: unknown; files?: unknown};

    return typeof text === "string" && Array.isArray(files) && files.every(isChatCommandFile);
}

export const isStartCommandMessageData = (data: unknown): data is CommandMessageData[typeof MESSAGE_TYPES.START_COMMAND] => {
    if(typeof data !== "object" || data === null) return false;

    if(!("type" in data) || data["type"] !== MESSAGE_TYPES.START_COMMAND) return false;

    if(!("command" in data) || typeof data["command"] !== "string") return false;

    if(!("body" in data) || !isChatCommandBody(data["body"])) return false;

    return true;
}

export const isJobMessageData = (
    data: unknown
): data is CommandMessageData[typeof MESSAGE_TYPES.CHECK_COMMAND | typeof MESSAGE_TYPES.CANCEL_COMMAND] => {
    if(typeof data !== "object" || data === null) return false;

    if(!("type" in data) || (data["type"] !== MESSAGE_TYPES.CHECK_COMMAND && data["type"] !== MESSAGE_TYPES.CANCEL_COMMAND)) return false;

    if(!("job" in data) || typeof data["job"] !== "string") return false;

    return true;
}

export type MessageResponse = {
    [MESSAGE_TYPES.FETCH_MODEL]: FetchModelResponse;
    [MESSAGE_TYPES.FETCH_AI_RESPONSE]: FetchAiResponse;
}

export type RuntimeConnectParams<T extends keyof MessageData> = {
    name: T;
    data: MessageData[T];
    onMessage: (response: MessageResponse[T]) => void;
    onDisconnect?: () => void;
};

export type StorageChanges = Record<string, {oldValue?: unknown; newValue?: unknown}>;

export type AttachedFileMessageData = {
    [MESSAGE_TYPES.STORE_ATTACHED_FILE]: {
        type: typeof MESSAGE_TYPES.STORE_ATTACHED_FILE;
        base64: string;
    };
    [MESSAGE_TYPES.READ_ATTACHED_FILE]: {
        type: typeof MESSAGE_TYPES.READ_ATTACHED_FILE;
        id: string;
    };
    [MESSAGE_TYPES.DELETE_ATTACHED_FILES]: {
        type: typeof MESSAGE_TYPES.DELETE_ATTACHED_FILES;
        ids: string[];
    };
}

export type StoreAttachedFileResponse = {success: true; id: string} | ErrorResponse;

export type ReadAttachedFileResponse = {success: true; base64: string} | ErrorResponse;

export const isStoreAttachedFileMessageData = (data: unknown): data is AttachedFileMessageData[typeof MESSAGE_TYPES.STORE_ATTACHED_FILE] =>
    typeof data === "object" && data !== null && "base64" in data && typeof data["base64"] === "string";

export const isReadAttachedFileMessageData = (data: unknown): data is AttachedFileMessageData[typeof MESSAGE_TYPES.READ_ATTACHED_FILE] =>
    typeof data === "object" && data !== null && "id" in data && typeof data["id"] === "string";

export const isDeleteAttachedFilesMessageData = (data: unknown): data is AttachedFileMessageData[typeof MESSAGE_TYPES.DELETE_ATTACHED_FILES] =>
    typeof data === "object" && data !== null && "ids" in data && Array.isArray(data["ids"])
    && data["ids"].every((id: unknown) => typeof id === "string");