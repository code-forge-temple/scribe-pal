/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useCallback, useEffect, useState} from "react";
import {MESSAGE_TYPES} from "../../../../common/constants";
import {useLatest} from "../../../hooks/useLatest";
import {useRuntimeMessage} from "../../../hooks/useRuntimeMessage";
import {polyfillRuntimeSendMessage} from "../../../privilegedAPIs/privilegedAPIs";
import {DeleteModelResponse, FetchModelsResponse, LlmModel} from "../../../services/ollamaService/types";

const NEW_MODEL_CHECK_MS = 2000;

type ModelListOptions = {
    /** Shows a ScribePal notice in the chat. */
    notify: (text: string) => void;
    /** After a model is deleted from Ollama, before the list is fetched again. */
    onDeleted: (modelName: string) => void;
};

const askForModels = () => polyfillRuntimeSendMessage<FetchModelsResponse | undefined>({type: MESSAGE_TYPES.FETCH_MODELS});

// A downloaded model is listed with its tag ("llama3" as "llama3:latest").
const listsModel = (models: LlmModel[], target: string) => models.some((model) => model.name.startsWith(target));

/** Ollama's models: fetched on opening and when the host changes, deleted on request, and watched while one downloads. */
export const useModelList = (options: ModelListOptions) => {
    const [models, setModels] = useState<LlmModel[]>([]);
    const latest = useLatest(options);

    const fetchModels = useCallback(() => {
        void askForModels().then((response) => {
            if (response?.success) {
                setModels(response.models);

                return;
            }

            latest.current.notify(response?.error ? `Error fetching models: ${response.error}` : "No models received from service worker.");
            setModels([]);
        });
    }, [latest]);

    // Until the downloaded model shows up in the list.
    const pollForNewModel = useCallback((targetModel: string) => {
        const intervalId = setInterval(() => {
            void askForModels().then((response) => {
                if (!response?.success) return;

                setModels(response.models);

                if (listsModel(response.models, targetModel)) {
                    clearInterval(intervalId);
                }
            });
        }, NEW_MODEL_CHECK_MS);
    }, []);

    const deleteModel = useCallback((modelName: string) => {
        if (!window.confirm("Are you sure you want to delete this model?")) return;

        void polyfillRuntimeSendMessage<DeleteModelResponse | undefined>({type: MESSAGE_TYPES.DELETE_MODEL, model: modelName}).then((response) => {
            if (!response?.success) {
                latest.current.notify(`Failed to delete model: ${response?.error ? response.error : "Unknown error"}`);

                return;
            }

            latest.current.onDeleted(modelName);
            fetchModels();
        });
    }, [latest, fetchModels]);

    useEffect(() => {
        fetchModels();
    }, [fetchModels]);

    useRuntimeMessage(MESSAGE_TYPES.ACTION_OLLAMA_HOST_UPDATED, fetchModels);

    return {models, fetchModels, pollForNewModel, deleteModel};
};
