/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useEffect} from "react";
import {MESSAGE_TYPES} from "../../../../common/constants";
import {useGlobalStorage} from "../../../hooks";
import {polyfillRuntimeSendMessage, polyfillStorageLocalGet} from "../../../privilegedAPIs/privilegedAPIs";
import {FetchModelContextLengthResponse} from "../../../services/ollamaService/types";
import {MODEL_CONTEXT_STORAGE_KEY, ModelContextMap} from "../../../utils/modelContext";

const fetchMaxContext = async (model: string): Promise<number | null | undefined> => {
    const {[MODEL_CONTEXT_STORAGE_KEY]: stored} = await polyfillStorageLocalGet(MODEL_CONTEXT_STORAGE_KEY);

    // Already there: the hook's own copy had only not arrived yet.
    if ((stored as ModelContextMap | undefined)?.[model] !== undefined) return undefined;

    const response = await polyfillRuntimeSendMessage<FetchModelContextLengthResponse | undefined>({type: MESSAGE_TYPES.FETCH_MODEL_CONTEXT_LENGTH, model});

    return response?.success ? response.contextLength : undefined;
};

/** The model's longest context, asked of Ollama once and then kept; null if it has none, undefined while it isn't known. */
export const useMaxContext = (model: string, isNeeded: boolean): number | null | undefined => {
    const [modelContextMap, setModelContextMap] = useGlobalStorage<ModelContextMap>(MODEL_CONTEXT_STORAGE_KEY, {});
    const maxContext = modelContextMap[model];
    const isAsked = isNeeded && model !== "" && maxContext === undefined;

    useEffect(() => {
        if (!isAsked) return;

        let isCurrent = true;

        // A failed lookup records nothing, and is tried again the next time; null would be kept for good.
        fetchMaxContext(model).then((fetched) => {
            if (isCurrent && fetched !== undefined) void setModelContextMap((current) => ({...current, [model]: fetched}));
        }).catch(() => undefined);

        return () => {
            isCurrent = false;
        };
    }, [isAsked, model, setModelContextMap]);

    return maxContext;
};
