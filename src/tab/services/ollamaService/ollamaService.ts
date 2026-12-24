/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {Ollama, Options} from "ollama/browser";
import {browser} from "../../../common/browser";
import {FetchAiResponse, FetchModelResponse, Message} from "../../utils/types";
import {DeleteModelResponse, FetchModelContextLengthResponse, FetchModelsResponse, FetchSeesImagesResponse} from "./types";
import {ThinkSetting} from "../../utils/llmSettings";
import {isCloudModel} from "../../utils/modelContext";
import {UNSEEN_IMAGE, withAttachedFiles} from "../../utils/attachedFiles";
import {readAttachedFile} from "../attachedFileStore";
import {joinThinking, splitInlineThinking} from "./inlineThinking";

type ReplySettings = {think?: ThinkSetting; temperature?: number; contextWindow?: number; keepModelSystem?: boolean};

const requestSettings = (model: string, {think, temperature, contextWindow}: ReplySettings): {think?: ThinkSetting; options?: Partial<Options>} => {
    const options: Partial<Options> = {};

    if (temperature !== undefined) options.temperature = temperature;

    // Ollama Cloud ignores num_ctx outright (200, never applied).
    if (contextWindow !== undefined && !isCloudModel(model)) options.num_ctx = contextWindow;

    return {
        // Never coerced: a level is the only control some models respond to. Omitted when
        // unset, which leaves the model to its default.
        ...(think !== undefined ? {think} : {}),
        ...(Object.keys(options).length ? {options} : {}),
    };
};

export class OllamaService {
    static #instance: OllamaService | null = null;
    #ollama: Ollama | null = null;

    constructor () {
        if (OllamaService.#instance) {
            return OllamaService.#instance;
        }

        OllamaService.#instance = this;
    }

    static getInstance (): OllamaService {
        if (!OllamaService.#instance) {
            OllamaService.#instance = new OllamaService();
        }

        return OllamaService.#instance;
    }

    static reloadInstance (): void {
        OllamaService.#instance = null;
        OllamaService.#instance = new OllamaService();
    }

    #createClient = async (fetchWith?: typeof fetch): Promise<Ollama> => {
        const {ollamaHost}: Record<string, unknown> = await browser.storage.local.get("ollamaHost");

        return new Ollama({host: ollamaHost as string | undefined, fetch: fetchWith});
    };

    getOllama = async (): Promise<Ollama> => {
        this.#ollama ??= await this.#createClient();

        return this.#ollama;
    };

    fetchModels = async (): Promise<FetchModelsResponse> => {
        try {
            const ollama = await this.getOllama();
            const {models} = await ollama.list();

            return {
                success: true,
                models
            };
        } catch (error) {
            console.error("Error fetching models:", error);

            return {
                success: false,
                error: error instanceof Error ? error.message : String(error)
            };
        }
    };

    #messagesFor = async (model: string, messages: Message[], keepModelSystem = false) => {
        const [modelSystem, seesImages] = await Promise.all([
            keepModelSystem && messages[0]?.role === "system" ? this.fetchModelSystem(model) : "",
            messages.some(hasImage) ? this.#seesImages(model) : true,
        ]);
        const withModelSystem = modelSystem
            ? [{...messages[0], content: `${modelSystem}\n\n${messages[0].content}`}, ...messages.slice(1)]
            : messages;

        return Promise.all(withModelSystem.map((message) => toOllamaMessage(message, seesImages)));
    };

    async *fetchAIResponse (
        messages: Message[],
        model: string,
        settings: ReplySettings = {},
        signal?: AbortSignal
    ): AsyncGenerator<FetchAiResponse, void, unknown> {
        try {
            // The library's own abort reaches a reply only once it has begun, minutes later when the model has to load first.
            const ollama = await this.#createClient((input, init) => fetch(input, {...init, signal}));
            const stream = await ollama.chat({
                model,
                messages: await this.#messagesFor(model, messages, settings.keepModelSystem),
                stream: true,
                keep_alive: "60m",
                ...requestSettings(model, settings)
            });
            let fullReply = "";
            let fullThinking = "";
            let promptEvalCount: number | undefined;
            let evalCount: number | undefined;

            for await (const part of stream) {
                if (part.message.thinking) {
                    fullThinking += part.message.thinking;
                }

                fullReply += part.message.content;

                // Only the terminating `done: true` part carries the token counts, and this
                // loop consumes it — so latch them here for the final yield below.
                if (typeof part.prompt_eval_count === "number") {
                    promptEvalCount = part.prompt_eval_count;
                }

                if (typeof part.eval_count === "number") {
                    evalCount = part.eval_count;
                }

                const {thinking: inlineThinking, reply} = splitInlineThinking(fullReply, false);

                yield {
                    success: true,
                    final: false,
                    reply,
                    thinking: joinThinking(fullThinking, inlineThinking)
                };
            }

            const {thinking: inlineThinking, reply} = splitInlineThinking(fullReply, true);

            yield {
                success: true,
                final: true,
                reply,
                thinking: joinThinking(fullThinking, inlineThinking),
                ...(promptEvalCount !== undefined ? {promptEvalCount} : {}),
                ...(evalCount !== undefined ? {evalCount} : {})
            };
        } catch (error) {
            if (signal?.aborted) return;

            console.error("Error fetching AI response:", error);

            yield {
                success: false,
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }

    async *pullModel (
        model: string
    ): AsyncGenerator<FetchModelResponse, void, unknown> {
        try {
            const ollama = await this.getOllama();
            const stream = await ollama.pull({model, stream: true});

            for await (const part of stream) {
                yield {
                    success: true,
                    reply: part.completed && part.total ? Math.floor(100 * (part.completed / part.total)) : 0
                };
            }
        } catch (error) {
            console.error("Error pulling model:", error);

            yield {
                success: false,
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }

    async deleteModel (model: string): Promise<DeleteModelResponse> {
        try {
            const ollama = await this.getOllama();

            await ollama.delete({model});

            return {
                success: true,
                reply: "Model deleted successfully"
            };
        } catch (error) {
            console.error("Error deleting model:", error);

            return {
                success: false,
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }

    fetchModelSystem = async (model: string): Promise<string> => {
        try {
            const {system} = await (await this.getOllama()).show({model});

            return system?.trim() ?? "";
        } catch (error) {
            console.error("Error fetching the model's system prompt:", error);

            return "";
        }
    };

    fetchSeesImages = async (model: string): Promise<FetchSeesImagesResponse> => {
        try {
            const {capabilities} = await (await this.getOllama()).show({model}) as {capabilities?: string[]};

            return {success: true, seesImages: capabilities?.length ? capabilities.includes("vision") : null};
        } catch (error) {
            console.error("Error fetching whether the model sees images:", error);

            return {success: false, error: error instanceof Error ? error.message : String(error)};
        }
    };

    // Only a clear no keeps images from a model: Ollama refuses the whole conversation for one image such a model gets.
    #seesImages = async (model: string): Promise<boolean> => {
        const response = await this.fetchSeesImages(model);

        return !response.success || response.seesImages !== false;
    };

    async fetchModelContextLength (model: string): Promise<FetchModelContextLengthResponse> {
        try {
            const ollama = await this.getOllama();
            const {model_info: modelInfo} = await ollama.show({model});
            // `model_info` is typed as a Map but arrives as a plain object (it comes straight
            // from `response.json()`), so it has to be indexed rather than `.get()`.
            const info = modelInfo as unknown as Record<string, unknown>;
            const architecture = info?.["general.architecture"];
            // The key is namespaced by architecture, e.g. "llama.context_length". Fall back to
            // scanning for the suffix when the model doesn't declare its architecture.
            const key = typeof architecture === "string"
                ? `${architecture}.context_length`
                : Object.keys(info ?? {}).find((infoKey) => infoKey.endsWith(".context_length"));
            const contextLength = key ? info[key] : undefined;

            return {
                success: true,
                contextLength: typeof contextLength === "number" && contextLength > 0 ? contextLength : null
            };
        } catch (error) {
            console.error("Error fetching model context length:", error);

            return {
                success: false,
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }

}

const INLINE_IMAGES = /!\[.*?\]\(data:image\/\w+;base64,([^)]+)\)/g;

const extractImages = (content: string) => [...content.matchAll(INLINE_IMAGES)].map(([, base64]) => base64);

const hasImage = ({content, files}: Message) => files?.some(({kind}) => kind === "image") || extractImages(content).length > 0;

async function toOllamaMessage ({files, ...message}: Message, seesImages: boolean) {
    const images = seesImages ? extractImages(message.content) : [];
    const content = message.content.replace(INLINE_IMAGES, seesImages ? "attached image" : `[${UNSEEN_IMAGE}]`);

    if (!files?.length) return {...message, content, images};

    const read = await Promise.all(files.map(async (file) => {
        const isUnseen = file.kind === "image" && !seesImages;

        // Named only: a large PDF's bytes mustn't be read for every message.
        return {file, isUnseen, base64: file.kind === "binary" || isUnseen ? undefined : await readAttachedFile(file.id)};
    }));

    return {...message, ...withAttachedFiles(content, read, images)};
}
