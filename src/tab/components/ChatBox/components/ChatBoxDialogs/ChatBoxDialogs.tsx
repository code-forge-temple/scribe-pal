/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React from "react";
import {AttachedFile, ChatDialog} from "../../../../utils/types";
import {CapturedTextModal} from "../CapturedTextModal";
import type {LargeCard} from "../../cards/openLarge";
import type {CaptureDraft} from "../ChatBoxTools";
import {FilesModal} from "../FilesModal";
import {ImageModal} from "../ImageModal";
import {LargeCardModal} from "../LargeCardModal";
import {PromptModal} from "../PromptModal";

/** The file open in a files dialog, among `files`. */
export type ViewedFile = {files: AttachedFile[]; id: string};

type ChatBoxDialogsProps = {
    openDialog: ChatDialog | null;
    captureDraft: CaptureDraft;
    capturedText: string;
    capturedImage: string;
    attachedFiles: AttachedFile[];
    viewedFile: ViewedFile;
    largeCard?: LargeCard;
    promptMessage: string;
    onSelectFile: (id: string) => void;
    onCapturedTextSave: (text: string) => void;
    onCapturedImageSave: (image: string) => void;
    onAttachedFilesSave: (files: AttachedFile[]) => void;
    onPromptSave: (prompt: string) => void;
    onClose: () => void;
};

export const ChatBoxDialogs = ({
    openDialog,
    captureDraft,
    capturedText,
    capturedImage,
    attachedFiles,
    viewedFile,
    largeCard,
    promptMessage,
    onSelectFile,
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
                selectedId={viewedFile.id}
                onSelect={onSelectFile}
                onUpdate={andClose(onAttachedFilesSave)} />
            <FilesModal
                visible={openDialog === "attachmentViewer"}
                files={viewedFile.files}
                selectedId={viewedFile.id}
                readOnly={true}
                onSelect={onSelectFile}
                onUpdate={onClose} />
            <LargeCardModal shown={largeCard} onClose={onClose} />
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
