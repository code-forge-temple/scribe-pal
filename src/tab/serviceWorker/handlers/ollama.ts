/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {MESSAGE_TYPES} from "../../../common/constants";
import {OllamaService} from "../../services/ollamaService";
import {answerLater, answerNow, MessageHandler} from "../answer";

const NO_MODEL = "No model provided";

const ollama = () => OllamaService.getInstance();

export const ollamaHandlers: Record<string, MessageHandler> = {
    [MESSAGE_TYPES.FETCH_MODELS]: (_request, _sender, respond) => answerLater(respond, ollama().fetchModels()),
    [MESSAGE_TYPES.DELETE_MODEL]: ({model}, _sender, respond) => (model
        ? answerLater(respond, ollama().deleteModel(model))
        : answerNow(respond, {error: NO_MODEL})),
    [MESSAGE_TYPES.FETCH_MODEL_CONTEXT_LENGTH]: ({model}, _sender, respond) => (model
        ? answerLater(respond, ollama().fetchModelContextLength(model))
        : answerNow(respond, {success: false, error: NO_MODEL})),
    [MESSAGE_TYPES.FETCH_SEES_IMAGES]: ({model}, _sender, respond) => (model
        ? answerLater(respond, ollama().fetchSeesImages(model))
        : answerNow(respond, {success: false, error: NO_MODEL})),
};
