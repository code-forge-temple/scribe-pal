/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useMemo} from "react";
import {usePersistentState} from "./usePersistentState";
import {attachErrorText, deleteStoredFiles, storeFile} from "../features/attachedFiles/attachedFiles";
import {ATTACHED_FILES_STORAGE_KEY} from "../utils/constants";
import {uniqueName, unusedFileIds} from "../utils/attachedFiles";
import {AttachedFile, ChatBoxIds, ChatMessage, isAttachedFile} from "../utils/types";

const sentFiles = (msg: ChatMessage) => msg.attachments ?? [];

export const useAttachedFiles = (ids: ChatBoxIds, chatLog: ChatMessage[], onError: (text: string) => void) => {
    const [stored, setStored] = usePersistentState<AttachedFile[]>(ATTACHED_FILES_STORAGE_KEY, [], ids);
    // Files kept before they were stored apart have no id, and a message carrying one would fail the background's check.
    const attachedFiles = useMemo(() => stored.filter(isAttachedFile), [stored]);

    const store = async (file: File) => {
        try {
            const attached = await storeFile(file);

            setStored((current) => [...current, {...attached, name: uniqueName(attached.name, new Set(current.map(({name}) => name)))}]);
        } catch (error) {
            onError(attachErrorText(file, error));
        }
    };

    // One after another, so they are listed in their order.
    const attach = (files: File[]) => {
        void (async () => {
            for (const file of files) await store(file);
        })();
    };

    const replaceAttachedFiles = (files: AttachedFile[]) => {
        deleteStoredFiles(unusedFileIds(attachedFiles, {log: chatLog, pending: files}));
        setStored(files);
    };

    const releaseFilesOf = (dropped: ChatMessage[], kept: ChatMessage[]) => {
        deleteStoredFiles(unusedFileIds(dropped.flatMap(sentFiles), {log: kept, pending: attachedFiles}));
    };

    const releaseAllFiles = () => {
        deleteStoredFiles(unusedFileIds([...attachedFiles, ...chatLog.flatMap(sentFiles)], {log: [], pending: []}));
    };

    return {attachedFiles, attach, replaceAttachedFiles, releaseFilesOf, releaseAllFiles};
};
