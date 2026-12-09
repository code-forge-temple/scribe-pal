/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React from "react";
import {AttachedFile, ChatDialog} from "../../../../utils/types";
import {CapturedTextModal} from "../CapturedTextModal";
import type {CaptureDraft} from "../ChatBoxTools";
import {FilesModal} from "../FilesModal";
import {ImageModal} from "../ImageModal";
import {PromptModal} from "../PromptModal";

type ChatBoxDialogsProps = {
    openDialog: ChatDialog | null;
    captureDraft: CaptureDraft;
    capturedText: string;
    capturedImage: string;
    attachedFiles: AttachedFile[];
    viewedAttachment: {files: AttachedFile[]; index: number} | null;
    promptMessage: string;
    onCapturedTextSave: (text: string) => void;
    onCapturedImageSave: (image: string) => void;
    onAttachedFilesSave: (files: AttachedFile[]) => void;
    onPromptSave: (prompt: string) => void;
    onClose: () => void;
};

// One array for every render: the files modal resets its list whenever this changes.
const NO_FILES: AttachedFile[] = [];

/** The chat box's dialogs, one open at a time; saving closes it. A new capture shows its draft until saved. */
export const ChatBoxDialogs = ({
    openDialog,
    captureDraft,
    capturedText,
    capturedImage,
    attachedFiles,
    viewedAttachment,
    promptMessage,
    onCapturedTextSave,
    onCapturedImageSave,
    onAttachedFilesSave,
    onPromptSave,
    onClose,
}: ChatBoxDialogsProps) => {
    const andClose = <T, >(save: (value: T) => void) => (value: T) => {
        save(value);
        onClose();
    };

    return (
        <>
            <CapturedTextModal
                visible={openDialog === "capturedText"}
                richText={captureDraft.text ?? capturedText}
                savedRichText={capturedText}
                onUpdate={andClose(onCapturedTextSave)} />
            <FilesModal
                visible={openDialog === "attachedFiles"}
                files={attachedFiles}
                onUpdate={andClose(onAttachedFilesSave)} />
            <FilesModal
                visible={openDialog === "attachmentViewer"}
                files={viewedAttachment?.files ?? NO_FILES}
                selectedIndex={viewedAttachment?.index}
                readOnly={true}
                onUpdate={onClose} />
            <ImageModal
                visible={openDialog === "capturedImage"}
                imageBase64={captureDraft.image ?? capturedImage}
                savedImageBase64={capturedImage}
                onUpdate={andClose(onCapturedImageSave)} />
            <PromptModal
                visible={openDialog === "prompt"}
                prompt={promptMessage}
                onUpdate={andClose(onPromptSave)} />
        </>
    );
};
