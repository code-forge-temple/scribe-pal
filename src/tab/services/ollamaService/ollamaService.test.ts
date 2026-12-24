/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {AttachedFile, FetchAiResponse, Message} from "../../utils/types";
import {readAttachedFile} from "../attachedFileStore";
import {OllamaService} from "./ollamaService";

vi.mock("../attachedFileStore", () => ({readAttachedFile: vi.fn(async (id: string) => btoa(`bytes of ${id}`))}));

vi.mock("../../../common/browser", () => ({browser: {storage: {local: {get: async () => ({ollamaHost: "http://ollama.test:11434"})}}}}));

const MESSAGES = [{role: "user", content: "hi"}];

const request = vi.fn<(url: string, init: {body: string; signal?: AbortSignal}) => Promise<Response>>();

const answer = (...parts: object[]) => new Response(parts.map((part) => `${JSON.stringify(part)}\n`).join(""));

const partsOf = async (reply: AsyncIterable<FetchAiResponse>) => {
    const parts: FetchAiResponse[] = [];

    for await (const part of reply) parts.push(part);

    return parts;
};

const sentBody = () => JSON.parse(request.mock.calls[0][1].body) as Record<string, unknown>;

describe("asking Ollama for a reply", () => {
    beforeEach(() => {
        request.mockReset();
        vi.stubGlobal("fetch", request);
        vi.spyOn(console, "error").mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("sends the settings made for the model, and leaves out the others", async () => {
        request.mockImplementation(async () => answer({message: {content: "hello"}}, {message: {content: ""}, done: true, eval_count: 3}));

        const parts = await partsOf(OllamaService.getInstance().fetchAIResponse(MESSAGES, "llama3", {think: false, temperature: 0.2, contextWindow: 4096}));

        expect(request.mock.calls[0][0]).toBe("http://ollama.test:11434/api/chat");
        expect(sentBody()).toMatchObject({model: "llama3", think: false, options: {temperature: 0.2, num_ctx: 4096}});
        expect(parts.at(-1)).toMatchObject({final: true, reply: "hello", evalCount: 3});

        request.mockClear();
        await partsOf(OllamaService.getInstance().fetchAIResponse(MESSAGES, "llama3"));
        expect(sentBody()).not.toHaveProperty("think");
        expect(sentBody()).not.toHaveProperty("options");
    });

    it("sends no context size to a cloud model, which ignores it", async () => {
        request.mockResolvedValue(answer({message: {content: "hello"}, done: true}));
        await partsOf(OllamaService.getInstance().fetchAIResponse(MESSAGES, "gemma4:31b-cloud", {contextWindow: 4096, temperature: 0.2}));

        expect(sentBody().options).toEqual({temperature: 0.2});
    });

    it("hangs up when it's stopped before the first answer, and reports no error", async () => {
        const stop = new AbortController();

        request.mockImplementation((_url, {signal}) => new Promise((_resolve, reject) => {
            signal?.addEventListener("abort", () => reject(new DOMException("The operation was aborted.", "AbortError")));
        }));

        const reply = partsOf(OllamaService.getInstance().fetchAIResponse(MESSAGES, "llama3", {}, stop.signal));

        await vi.waitFor(() => expect(request).toHaveBeenCalled());
        stop.abort();

        expect(await reply).toEqual([]);
        expect(console.error).not.toHaveBeenCalled();
    });

    it("answers with the error when Ollama can't be reached", async () => {
        request.mockRejectedValue(new Error("Failed to fetch"));

        expect(await partsOf(OllamaService.getInstance().fetchAIResponse(MESSAGES, "llama3"))).toEqual([{success: false, error: "Failed to fetch"}]);
    });
});

const PICTURE: AttachedFile = {id: "f1", name: "scan.png", mimeType: "image/png", size: 5, kind: "image"};
const NOTES: AttachedFile = {id: "f2", name: "notes.md", mimeType: "text/markdown", size: 5, kind: "text"};

const WITH_IMAGES: Message[] = [
    {role: "user", content: "look at @attached-files", files: [PICTURE, NOTES]},
    {role: "assistant", content: "A wrist."},
    {role: "user", content: "and \n![Captured Image](data:image/png;base64,QUJD)\n?"},
];

describe("images in the conversation", () => {
    const requestsTo = (path: string) => request.mock.calls.filter(([url]) => url.endsWith(path));

    /** Each message as sent for a reply; `show` is what Ollama says of the model. */
    const sentFor = async (messages: Message[], show: () => Response) => {
        request.mockImplementation(async (url) => (url.endsWith("/api/show") ? show() : answer({message: {content: "ok"}, done: true})));
        await partsOf(OllamaService.getInstance().fetchAIResponse(messages, "llama3"));

        return (JSON.parse(requestsTo("/api/chat")[0][1].body) as {messages: Required<Message>[]}).messages;
    };

    const capable = (...capabilities: string[]) => () => Response.json({capabilities});

    beforeEach(() => {
        request.mockReset();
        vi.mocked(readAttachedFile).mockClear();
        vi.stubGlobal("fetch", request);
        vi.spyOn(console, "error").mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("reach a model that sees images", async () => {
        const [first, , last] = await sentFor(WITH_IMAGES, capable("completion", "vision"));

        expect(first.images).toEqual([btoa("bytes of f1")]);
        expect(first.content).toContain("### Image 1 (file name \"scan.png\") attached");
        expect(last.images).toEqual(["QUJD"]);
        expect(last.content).toContain("attached image");
    });

    it("are only named to one that doesn't, in earlier messages too, and its other files stay", async () => {
        const messages = await sentFor(WITH_IMAGES, capable("completion", "tools"));

        expect(messages.flatMap(({images}) => images)).toEqual([]);
        expect(messages[0].content).toContain("### File name \"scan.png\"\n[scan.png: an image that isn't shown to you, because you can't see images]");
        expect(messages[0].content).toContain("bytes of f2");
        expect(messages[2].content).toBe("and \n[an image that isn't shown to you, because you can't see images]\n?");
        expect(readAttachedFile).toHaveBeenCalledExactlyOnceWith("f2");
    });

    it.each([
        ["an Ollama that doesn't say", () => Response.json({system: ""})],
        ["one that can't answer", () => new Response("down", {status: 500})],
    ])("are sent with %s", async (_what, show) => {
        const [first] = await sentFor(WITH_IMAGES, show);

        expect(first.images).toHaveLength(1);
    });

    it("are asked about only when there are any", async () => {
        await sentFor(MESSAGES, capable("completion"));

        expect(requestsTo("/api/show")).toHaveLength(0);
    });
});
