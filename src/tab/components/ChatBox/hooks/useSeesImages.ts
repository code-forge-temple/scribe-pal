/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useEffect, useState} from "react";
import {MESSAGE_TYPES} from "../../../../common/constants";
import {polyfillRuntimeSendMessage} from "../../../privilegedAPIs/privilegedAPIs";
import {FetchSeesImagesResponse} from "../../../services/ollamaService/types";

/** Whether the model sees images; null while it isn't known, or when Ollama can't tell. */
export const useSeesImages = (model: string, isNeeded: boolean): boolean | null => {
    const [answer, setAnswer] = useState<{model: string; seesImages: boolean | null} | null>(null);

    useEffect(() => {
        if (!isNeeded || !model) return;

        let isCurrent = true;

        polyfillRuntimeSendMessage<FetchSeesImagesResponse | undefined>({type: MESSAGE_TYPES.FETCH_SEES_IMAGES, model}).then((response) => {
            if (isCurrent && response?.success) setAnswer({model, seesImages: response.seesImages});
        }).catch(() => undefined);

        return () => {
            isCurrent = false;
        };
    }, [model, isNeeded]);

    return answer?.model === model ? answer.seesImages : null;
};
