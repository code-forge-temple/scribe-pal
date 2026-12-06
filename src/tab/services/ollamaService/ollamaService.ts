/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {Ollama, Options} from "ollama/browser";
import {browser} from "../../../common/browser";
import {ErrorResponse, FetchAiResponse, FetchModelResponse, Message} from "../../utils/types";
import {DeleteModelResponse, FetchModelContextLengthResponse, FetchModelsResponse} from "./types";
import {ThinkSetting} from "../../utils/llmSettings";
import {isCloudModel} from "../../utils/modelContext";
import {withAttachedFiles} from "../../utils/attachedFiles";
import {readAttachedFile} from "../attachedFileStore";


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

    getOllama = async (): Promise<Ollama> => {
        if (!this.#ollama) {
            const {ollamaHost: host} = await browser.storage.local.get("ollamaHost");

            this.#ollama = new Ollama({host});
        }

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

    async *fetchAIResponse (
        messages: Message[],
        model: string,
        settings?: {think?: ThinkSetting; temperature?: number; contextWindow?: number; keepModelSystem?: boolean}
    ): AsyncGenerator<FetchAiResponse, void, unknown> {
        try {
            const ollama = await this.getOllama();
            const modelSystem = settings?.keepModelSystem && messages[0]?.role === "system" ? await this.fetchModelSystem(model) : "";
            const withModelSystem = modelSystem
                ? [{...messages[0], content: `${modelSystem}\n\n${messages[0].content}`}, ...messages.slice(1)]
                : messages;
            const updatedMessages = await Promise.all(withModelSystem.map(toOllamaMessage));
            // Built as one object rather than two conditional `{options: ...}` spreads,
            // which would overwrite each other key-for-key.
            const options: Partial<Options> = {};

            if (settings?.temperature !== undefined) {
                options.temperature = settings.temperature;
            }

            // Ollama Cloud ignores num_ctx outright (200, never applied).
            if (settings?.contextWindow !== undefined && !isCloudModel(model)) {
                options.num_ctx = settings.contextWindow;
            }

            const stream = await ollama.chat({
                model,
                messages: updatedMessages,
                stream: true,
                keep_alive: "60m",
                // Never coerced: a level is the only control some models respond to. Omitted when
                // unset, which leaves the model to its default.
                ...(settings?.think !== undefined ? {think: settings.think} : {}),
                ...(Object.keys(options).length ? {options} : {})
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

    async fetchModelContextLength (model: string): Promise<FetchModelContextLengthResponse> {
        try {
            const ollama = await this.getOllama();
            const {model_info: modelInfo} = await ollama.show({model});
            // `model_info` is typed as a Map but arrives as a plain object (it comes straight
            // from `response.json()`), so it has to be indexed rather than `.get()`.
            const info = modelInfo as unknown as Record<string, any>;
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

    abortAIResponse = async (): Promise<{success: true} | ErrorResponse> => {
        try {
            const ollama = await this.getOllama();
            ollama.abort();

            return {
                success: true
            };
        } catch (error) {
            console.error("Error aborting current conversation:", error);

            return {
                success: false,
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }
}

// Models whose Ollama template doesn't declare thinking write it into the reply between their own markers.
const INLINE_THINKING_FORMATS: {open: string; close: string; label?: RegExp}[] = [
    // MedGemma 1.5 (4B): "<unused94> thought …<unused95>answer". The label is a lowercase "thought" before a space, a line
    // break or the closing marker, so an answer after the marker alone ("Thought patterns…", "thought-provoking…") isn't.
    {open: "<unused94>", close: "<unused95>", label: /^\s*thought(?=\s|<unused95>|$)/},
    // DeepSeek-R1-style models.
    {open: "<think>", close: "</think>"},
];

// Only reasoning that opens the reply: a reply merely mentioning a marker stays as it is. Run on the whole
// reply so far, since a marker can arrive split across chunks; until `final`, a possible marker's start is held back.
function splitInlineThinking (raw: string, final: boolean): {thinking: string; reply: string} {
    const text = raw.trimStart();

    for (const {open, close, label} of INLINE_THINKING_FORMATS) {
        if (!final && text.length < open.length && open.startsWith(text)) return {thinking: "", reply: ""};

        if (!text.startsWith(open)) continue;

        const afterOpen = text.slice(open.length);
        const body = label ? afterOpen.replace(label, "") : afterOpen;
        const bareMarker = label !== undefined && !label.test(afterOpen);
        const end = body.indexOf(close);

        // A complete reply whose closing marker never came: MedGemma's marker alone, with no label after it, opens some
        // of its answers, so that's all reply. Anything else (a <think> block, MedGemma's labelled thought) is thinking
        // cut short, by the token limit say, and stays thinking.
        if (end === -1) return final && bareMarker ? {thinking: "", reply: body.trim()} : {thinking: body.trim(), reply: ""};

        return {thinking: body.slice(0, end).trim(), reply: body.slice(end + close.length).trimStart()};
    }

    return {thinking: "", reply: raw};
}

// The server's thinking and the thinking written into the reply, a blank line apart, so one's last sentence doesn't
// run into the other's first.
function joinThinking (fromServer: string, inline: string): string | undefined {
    return [fromServer, inline].filter(Boolean).join("\n\n") || undefined;
}

async function toOllamaMessage ({files, ...message}: Message) {
    const images = extractImages(message.content);
    const content = message.content.replace(/!\[.*?\]\(data:image\/\w+;base64,([^)]+)\)/g, "attached image");

    if (!files?.length) return {...message, content, images};

    // Named only: a large PDF's bytes mustn't be read for every message.
    const read = await Promise.all(files.map(async (file) => ({file, base64: file.kind === "binary" ? undefined : await readAttachedFile(file.id)})));

    return {...message, ...withAttachedFiles(content, read, images)};
}

function extractImages (content: string): string[] {
    const imageRegex = /!\[.*?\]\(data:image\/\w+;base64,([^)]+)\)/g;
    const images: string[] = [];
    let match;

    while ((match = imageRegex.exec(content)) !== null) {
        images.push(match[1]);
    }

    return images;
}