/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useEffect} from "react";
import {browser} from "../../common/browser";
import {useLatest} from "./useLatest";

/** Runs `onMessage` when the service worker sends this tab a message of `type`. */
export const useRuntimeMessage = (type: string, onMessage: () => void) => {
    const latest = useLatest(onMessage);

    useEffect(() => {
        const listener = (message: {type?: unknown}) => {
            if (message?.type === type) latest.current();
        };

        browser.runtime.onMessage.addListener(listener);

        return () => {
            browser.runtime.onMessage.removeListener(listener);
        };
    }, [type, latest]);
};
