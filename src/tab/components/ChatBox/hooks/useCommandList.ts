/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useCallback, useEffect, useMemo, useState} from "react";
import {MESSAGE_TYPES} from "../../../../common/constants";
import {useRuntimeMessage} from "../../../hooks/useRuntimeMessage";
import {polyfillRuntimeSendMessage} from "../../../privilegedAPIs/privilegedAPIs";
import {AgenticSignalCommand, FetchCommandsResponse} from "../../../services/agenticSignalService/types";
import {COMMANDS_CHECKING, commandsNotice} from "../../../utils/agenticSignal";

/**
 * Agentic Signal's commands, fetched on opening, when its settings change, and whenever the message starts with `/`:
 * commands come and go as workflows are switched on and off.
 */
export const useCommandList = (message: string) => {
    const [commands, setCommands] = useState<AgenticSignalCommand[]>([]);
    // Until the first answer; later fetches keep showing the last one until theirs arrives.
    const [notice, setNotice] = useState<string | undefined>(COMMANDS_CHECKING);

    const fetchCommands = useCallback(async () => {
        const response = await polyfillRuntimeSendMessage<FetchCommandsResponse | undefined>({type: MESSAGE_TYPES.FETCH_COMMANDS})
            .catch(() => undefined);

        setCommands(response?.success ? response.commands : []);
        setNotice(commandsNotice(response));

        return response;
    }, []);

    const startsWithCommand = /^\s*\//.test(message);

    useEffect(() => {
        void fetchCommands();
    }, [fetchCommands]);

    useEffect(() => {
        if (startsWithCommand) void fetchCommands();
    }, [startsWithCommand, fetchCommands]);

    useRuntimeMessage(MESSAGE_TYPES.ACTION_AGENTIC_SIGNAL_UPDATED, () => {
        void fetchCommands();
    });

    const suggestions = useMemo(() => commands.map(({command, description}) => ({value: `/${command}`, description})), [commands]);
    const names = useMemo(() => commands.map(({command}) => command), [commands]);

    return {commands, notice, suggestions, names, fetchCommands};
};
