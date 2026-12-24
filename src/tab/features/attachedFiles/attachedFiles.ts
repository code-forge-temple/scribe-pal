/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {MESSAGE_TYPES} from "../../../common/constants";
import {polyfillRuntimeSendMessage} from "../../privilegedAPIs/privilegedAPIs";
import {fileKindOfBase64, formatFileSize, mimeTypeFor} from "../../utils/attachedFiles";
import {AttachedFile, ReadAttachedFileResponse, StoreAttachedFileResponse} from "../../utils/types";

const NO_ANSWER = "The extension's background script didn't answer.";

// The bytes go to the background as base64, a third larger, in one message, and Chrome refuses a message over 64 MiB.
const MAX_FILE_BYTES = 47 * 1024 * 1024;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

// A string, not file.arrayBuffer(): in Firefox the page's File hands a content script a buffer it may not wrap in a typed array.
const readAsBase64 = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
        const dataUrl = String(reader.result);

        resolve(dataUrl.slice(dataUrl.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("it couldn't be read. To attach a folder, attach the files in it."));
    reader.readAsDataURL(file);
});

export const storeFile = async (file: File): Promise<AttachedFile> => {
    if (file.size > MAX_FILE_BYTES) throw new Error(`it's ${formatFileSize(file.size)}, and files can be up to ${formatFileSize(MAX_FILE_BYTES)}.`);

    const base64 = await readAsBase64(file);
    const kind = fileKindOfBase64(file.name, base64);
    const response: StoreAttachedFileResponse | undefined = await polyfillRuntimeSendMessage({type: MESSAGE_TYPES.STORE_ATTACHED_FILE, base64});

    if (!response?.success) throw new Error(response?.error ?? NO_ANSWER);

    return {id: response.id, name: file.name, mimeType: mimeTypeFor(file.name, kind, file.type), size: file.size, kind};
};

export const readStoredFile = async (id: string): Promise<{base64: string} | {error: string}> => {
    try {
        const response: ReadAttachedFileResponse | undefined = await polyfillRuntimeSendMessage({type: MESSAGE_TYPES.READ_ATTACHED_FILE, id});

        return response?.success ? {base64: response.base64} : {error: response?.error ?? NO_ANSWER};
    } catch (error) {
        return {error: errorText(error)};
    }
};

export const deleteStoredFiles = (ids: string[]) => {
    if (ids.length) polyfillRuntimeSendMessage({type: MESSAGE_TYPES.DELETE_ATTACHED_FILES, ids}).catch(() => undefined);
};

export const attachErrorText = (file: File, error: unknown) => `Couldn't attach ${file.name}: ${errorText(error)}`;
