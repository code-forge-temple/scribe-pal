/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useRef} from "react";
import PromptSvg from "../../../../assets/eye-solid.svg";
import CaptureTxtSvg from "../../../../assets/menu-scale.svg";
import CaptureImgSvg from "../../../../assets/media-image.svg";
import AttachSvg from "../../../../assets/attachment.svg";
import {startCapture} from "../../../../features/capture/captureTool";
import {startCaptureImage} from "../../../../features/capture/captureImageTool";
import {setChatsVisible} from "../../../../utils/chatVisibility";
import {ATTACHED_TAG, CAPTURED_IMAGE_TAG, CAPTURED_TAG} from "../../../../utils/constants";
import {Reference} from "../../../../utils/references";
import {AttachedFile, ChatDialog} from "../../../../utils/types";
import {useSeesImages} from "../../hooks/useSeesImages";
import {ReferencesList} from "../ReferencesList";
import {Tools} from "../Tools";

export type CaptureDraft = {text?: string; image?: string};

type ChatBoxToolsProps = {
    modelName: string;
    references: Reference[];
    attachedFiles: AttachedFile[];
    promptMessage: string;
    onCaptured: (dialog: "capturedText" | "capturedImage", draft: CaptureDraft) => void;
    onAttach: (files: File[]) => void;
    onShowDialog: (dialog: ChatDialog) => void;
    onViewAttachedFiles: () => void;
    onClearCapturedText: () => void;
    onClearCapturedImage: () => void;
    onClearAttachedFiles: () => void;
};

type ReferenceActions = {tooltip: string; onClick: () => void; onClose: () => void};

export const ChatBoxTools = ({
    modelName,
    references,
    attachedFiles,
    promptMessage,
    onCaptured,
    onAttach,
    onShowDialog,
    onViewAttachedFiles,
    onClearCapturedText,
    onClearCapturedImage,
    onClearAttachedFiles,
}: ChatBoxToolsProps) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const hasImage = references.includes(CAPTURED_IMAGE_TAG) || attachedFiles.some(({kind}) => kind === "image");
    const seesImages = useSeesImages(modelName, hasImage);

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = [...(event.target.files ?? [])];

        if (!files.length) return;

        onAttach(files);

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    // The chat boxes hide while a capture is made, so they aren't in it.
    const captureText = () => {
        setChatsVisible(false);
        startCapture((text) => {
            setChatsVisible(true);
            onCaptured("capturedText", {text});
        });
    };

    const captureImage = () => {
        setChatsVisible(false);
        startCaptureImage((image) => {
            setChatsVisible(true);
            onCaptured("capturedImage", {image});
        });
    };

    const iconClass = (reference: Reference) => (references.includes(reference) ? "icon" : "");

    const referenceActions: Record<Reference, ReferenceActions> = {
        [CAPTURED_TAG]: {tooltip: "Click to view captured text", onClick: () => onShowDialog("capturedText"), onClose: onClearCapturedText},
        [CAPTURED_IMAGE_TAG]: {tooltip: "Click to view captured image", onClick: () => onShowDialog("capturedImage"), onClose: onClearCapturedImage},
        [ATTACHED_TAG]: {tooltip: "Click to view attached files", onClick: onViewAttachedFiles, onClose: onClearAttachedFiles},
    };

    return (
        <>
            <input
                ref={fileInputRef}
                type="file"
                name="attachments"
                aria-label="Attach files"
                multiple
                style={{display: "none"}}
                onChange={handleFileChange}
            />
            <Tools actions={[
                {call: captureText, label: <>Capture <CaptureTxtSvg className={iconClass(CAPTURED_TAG)} /></>, tooltip: "capture text"},
                {call: captureImage, label: <>Capture <CaptureImgSvg className={iconClass(CAPTURED_IMAGE_TAG)} /></>, tooltip: "capture image"},
                {call: () => fileInputRef.current?.click(), label: <>Attach <AttachSvg className={iconClass(ATTACHED_TAG)} /></>, tooltip: "attach files"},
                {call: () => onShowDialog("prompt"), label: "Prompt", tooltip: "add prompt", icon: promptMessage ? <PromptSvg className="icon" /> : undefined},
            ]} />
            {/* Only what the user can type with @: the files themselves are in the dialog that @attached-files opens. */}
            <ReferencesList
                list={references.map((reference) => ({text: reference, ...referenceActions[reference]}))}
                note={hasImage && seesImages === false ? `${modelName} can't see images: a message sends it only their names.` : undefined}
            />
        </>
    );
};
