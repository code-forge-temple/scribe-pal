/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {browser} from "../../../common/browser";
import {ATTACHED_FILES_STORAGE_KEY, CHAT_LOG_STORAGE_KEY} from "../../utils/constants";
import {getTabStorage} from "../../utils/storageHelper";
import {
    ChatCommandBody,
    ChatMessage,
    CommandBody,
    CommandFile,
    ReadAttachedFileResponse,
    StoreAttachedFileResponse,
    isAttachedFile
} from "../../utils/types";

// Each file under its own key: the chat boxes' state is one entry, rewritten whole on every save.
const keyOf = (id: string) => `attachedFile:${id}`;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export const storeAttachedFile = async (base64: string): Promise<StoreAttachedFileResponse> => {
    const id = crypto.randomUUID();

    try {
        await browser.storage.local.set({[keyOf(id)]: base64});

        return {success: true, id};
    } catch (error) {
        return {success: false, error: errorText(error)};
    }
};

export const readAttachedFile = async (id: string): Promise<string | undefined> => {
    const stored: unknown = (await browser.storage.local.get(keyOf(id)))[keyOf(id)];

    return typeof stored === "string" ? stored : undefined;
};

export const readAttachedFileResponse = async (id: string): Promise<ReadAttachedFileResponse> => {
    try {
        const base64 = await readAttachedFile(id);

        return base64 === undefined ? {success: false, error: "This file is no longer stored."} : {success: true, base64};
    } catch (error) {
        return {success: false, error: errorText(error)};
    }
};

export const deleteAttachedFiles = async (ids: string[]): Promise<void> => {
    if (ids.length) await browser.storage.local.remove(ids.map(keyOf));
};

const attachedFileIdsOf = (chatBoxStorage: Record<string, unknown> | undefined): string[] => {
    const pending = chatBoxStorage?.[ATTACHED_FILES_STORAGE_KEY];
    const log = chatBoxStorage?.[CHAT_LOG_STORAGE_KEY];
    const sent = Array.isArray(log) ? (log as ChatMessage[]).flatMap((msg) => msg.attachments ?? []) : [];

    return [...(Array.isArray(pending) ? pending as unknown[] : []), ...sent].filter(isAttachedFile).map(({id}) => id);
};

export const deleteTabAttachedFiles = async (tabId: number): Promise<void> => {
    const {chatBoxes} = await getTabStorage(tabId);

    await deleteAttachedFiles([...new Set(Object.values(chatBoxes ?? {}).flatMap(attachedFileIdsOf))]);
};

export const commandBodyWithFiles = async (body: ChatCommandBody): Promise<CommandBody | {missing: string}> => {
    const files: CommandFile[] = [];

    for (const file of body.value.files) {
        if ("base64" in file) {
            files.push(file);

            continue;
        }

        const base64 = await readAttachedFile(file.fileId);

        if (base64 === undefined) return {missing: file.name};

        files.push({name: file.name, base64, ...(file.mimeType ? {mimeType: file.mimeType} : {})});
    }

    return {...body, value: {...body.value, files}};
};
