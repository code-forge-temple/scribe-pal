/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useEffect, useRef} from "react";
import {useLatest} from "../../../hooks/useLatest";
import {CommandCall} from "../../../utils/types";
import {ActiveRun, cancelAllCommandRuns, cancelCommandRun, resumeCommandRuns, RunContext, startCommandRun} from "../commandRuns";
import type {ChatSession} from "../session";

/** The chat box's Agentic Signal command runs: started, cancelled, and once the chat box has loaded, resumed after a reload. */
export const useCommandRuns = (session: ChatSession, isLoaded: boolean) => {
    const runs = useRef(new Map<string, ActiveRun>());
    const context: RunContext = {...session, runs: runs.current};
    const latestContext = useLatest(context);

    // Polling lives here, not in the service worker: Chrome stops a worker whose own timers are its only activity.
    useEffect(() => {
        if (isLoaded) resumeCommandRuns(latestContext.current);
    }, [isLoaded, latestContext]);

    return {
        startCommandRun: (command: CommandCall, request: string, clearInput: boolean) => startCommandRun(context, command, request, clearInput),
        cancelCommandRun: (messageId: string) => cancelCommandRun(context, messageId),
        cancelAllCommandRuns: () => cancelAllCommandRuns(context),
    };
};
