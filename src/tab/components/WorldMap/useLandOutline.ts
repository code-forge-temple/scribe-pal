/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useEffect, useState} from "react";
import {MESSAGE_TYPES} from "../../../common/constants";
import {polyfillRuntimeSendMessage} from "../../privilegedAPIs/privilegedAPIs";
import type {ErrorResponse} from "../../utils/types";
import type {FlatLine} from "./mapFrame";

/** The land's outlines, and the countries' borders on it: Natural Earth's 1:50m (public domain), in assets/land.json. */
export type LandOutline = {rings: FlatLine[]; borders: FlatLine[]};

let loaded: LandOutline | undefined;
let loading: Promise<void> | undefined;

const load = async () => {
    const response = await polyfillRuntimeSendMessage<{success: true; outline: LandOutline} | ErrorResponse | undefined>({type: MESSAGE_TYPES.READ_LAND_OUTLINE});

    if (response?.success) loaded = response.outline;
};

/** 0.3 MB, so the service worker hands it over once a map is shown. Until then, and without it, a map has only what is drawn on it. */
export const useLandOutline = () => {
    const [outline, setOutline] = useState(loaded);

    useEffect(() => {
        if (outline) return;

        let isGone = false;

        loading ??= load().catch(() => { /* the next map asks again */ }).finally(() => { loading = undefined; });
        void loading.then(() => { if (!isGone) setOutline(loaded); });

        return () => { isGone = true; };
    }, [outline]);

    return outline;
};
