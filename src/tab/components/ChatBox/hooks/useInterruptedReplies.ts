/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useEffect} from "react";
import {EXTENSION_NAME} from "../../../../common/constants";
import {useLatest} from "../../../hooks/useLatest";
import type {ChatSession} from "../session";

export const REPLY_INTERRUPTED = "This reply was cut off: the page was reloaded or left before it arrived. Re-send the message to ask again.";

/** A reply saved as still loading lost its stream with the page that asked for it. A command's run is resumed instead (useCommandRuns). */
export const useInterruptedReplies = (session: Pick<ChatSession, "latest" | "setChatLog">, isChatLogLoaded: boolean) => {
    const latestSession = useLatest(session);

    useEffect(() => {
        if (!isChatLogLoaded) return;

        const {latest, setChatLog} = latestSession.current;

        for (const {id, loading, commandRun} of latest.current.chatLog) {
            if (loading && !commandRun) setChatLog({text: `${EXTENSION_NAME}: ${REPLY_INTERRUPTED}`, messageId: id});
        }
    }, [isChatLogLoaded, latestSession]);
};
