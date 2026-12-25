/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {MESSAGE_TYPES} from "../../../common/constants";
import {polyfillScriptingExecuteScript} from "../../privilegedAPIs/privilegedAPIs";
import {downloadStructure} from "../../services/structureService";
import {readStructure} from "../../utils/structureData";
import {answerLater, answerNow, MessageHandler} from "../answer";

export const structureHandlers: Record<string, MessageHandler> = {
    [MESSAGE_TYPES.LOAD_3D_LIBRARY]: (_request, sender, respond) => (sender.tab?.id === undefined
        ? answerNow(respond, {success: false, error: "No tab to load it in"})
        : answerLater(respond, polyfillScriptingExecuteScript({target: {tabId: sender.tab.id}, files: ["3dmol.js"]}).then(() => ({success: true})))),
    [MESSAGE_TYPES.FETCH_STRUCTURE]: ({structure}, _sender, respond) => {
        const data = readStructure(structure);

        return data ? answerLater(respond, downloadStructure(data)) : answerNow(respond, {state: "failed", reason: "No structure provided"});
    },
};
