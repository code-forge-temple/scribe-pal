/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useState} from "react";
import {ChatDialog} from "../../../utils/types";
import type {ViewedFile} from "../components/ChatBoxDialogs";
import type {CaptureDraft} from "../components/ChatBoxTools";

export const useChatDialogs = () => {
    const [openDialog, setOpenDialog] = useState<ChatDialog | null>(null);
    const [captureDraft, setCaptureDraft] = useState<CaptureDraft>({});
    const [viewedFile, setViewedFile] = useState<ViewedFile>({files: [], id: ""});

    // Opening or closing any dialog drops a capture that wasn't saved.
    const showDialog = (dialog: ChatDialog | null, draft: CaptureDraft = {}) => {
        setCaptureDraft(draft);
        setOpenDialog(dialog);
    };

    return {
        openDialog,
        captureDraft,
        viewedFile,
        showDialog,
        viewFile: (dialog: "attachedFiles" | "attachmentViewer", file: ViewedFile) => {
            setViewedFile(file);
            showDialog(dialog);
        },
        selectFile: (id: string) => setViewedFile((viewed) => ({...viewed, id})),
    };
};
