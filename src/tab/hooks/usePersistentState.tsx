/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useState, useEffect, useCallback} from "react";
import {ChatBoxIds} from "../utils/types";
import {polyfillGetTabStorage} from "../privilegedAPIs/privilegedAPIs";
import {updateChatBoxStorage} from "../utils/tabStorage";

export function usePersistentState<T> (
    key: string,
    defaultValue: T,
    {tabId, chatBoxId}: ChatBoxIds
): [T, React.Dispatch<React.SetStateAction<T>>, boolean] {
    const [state, setState] = useState<T>(defaultValue);
    const [isLoaded, setIsLoaded] = useState(false);

    const loadState = useCallback(async () => {
        try {
            const currentTab = await polyfillGetTabStorage(tabId);
            const value = currentTab.chatBoxes[chatBoxId]?.[key] as T | undefined;

            if (value !== undefined) {
                setState(value);
            }
        } catch { /* unreadable storage: keep the default, and keep saving what changes */ }

        setIsLoaded(true);
    }, [tabId, chatBoxId, key]);

    const persistState = useCallback(async () => {
        await updateChatBoxStorage({tabId, chatBoxId}, (chatBoxStorage) => {
            chatBoxStorage[key] = state;
        });
    }, [tabId, chatBoxId, key, state]);

    useEffect(() => {
        void loadState();
    }, [loadState]);

    // Not before the load: the default would be written over the stored value until it arrives.
    useEffect(() => {
        if (isLoaded) void persistState();
    }, [persistState, isLoaded]);

    return [state, setState, isLoaded];
}