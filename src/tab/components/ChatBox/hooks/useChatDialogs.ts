/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useCallback, useState} from "react";
import {ChatDialog} from "../../../utils/types";
import type {OpenedChart, ShownChart} from "../cards/chart/openChart";
import type {ViewedFile} from "../components/ChatBoxDialogs";
import type {CaptureDraft} from "../components/ChatBoxTools";

export const useChatDialogs = () => {
    const [openDialog, setOpenDialog] = useState<ChatDialog | null>(null);
    const [captureDraft, setCaptureDraft] = useState<CaptureDraft>({});
    const [viewedFile, setViewedFile] = useState<ViewedFile>({files: [], id: ""});
    const [shownChart, setShownChart] = useState<ShownChart>();

    // Opening or closing any dialog drops a capture that wasn't saved.
    const showDialog = useCallback((dialog: ChatDialog | null, draft: CaptureDraft = {}) => {
        setCaptureDraft(draft);
        setOpenDialog(dialog);
    }, []);

    // The same function for good: every chart in the chat takes it from the context, and would render again with another.
    const openChart = useCallback((opened: OpenedChart) => {
        setShownChart((last) => ({...opened, opening: (last?.opening ?? 0) + 1}));
        showDialog("chart");
    }, [showDialog]);

    return {
        openDialog,
        captureDraft,
        viewedFile,
        shownChart: openDialog === "chart" ? shownChart : undefined,
        openChart,
        showDialog,
        viewFile: (dialog: "attachedFiles" | "attachmentViewer", file: ViewedFile) => {
            setViewedFile(file);
            showDialog(dialog);
        },
        selectFile: (id: string) => setViewedFile((viewed) => ({...viewed, id})),
    };
};
