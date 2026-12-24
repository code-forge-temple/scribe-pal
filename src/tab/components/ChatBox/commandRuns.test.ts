/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {MESSAGE_TYPES} from "../../../common/constants";
import {commandFailureText, commandInterruptedText, commandLostText} from "../../utils/agenticSignal";
import {ChatMessage, CommandCall, Message} from "../../utils/types";
import {cancelCommandRun, modelFor, resumeCommandRuns, RunContext, startCommandRun} from "./commandRuns";

const mocks = vi.hoisted(() => ({
    send: vi.fn<(message: {type: string; job?: string}) => Promise<unknown>>(),
    streamReply: vi.fn<(session: unknown, conversation: Message[], messageId: string, options: {model?: string}) => void>(),
}));

vi.mock("../../privilegedAPIs/privilegedAPIs", () => ({polyfillRuntimeSendMessage: mocks.send}));
vi.mock("./replyStream", () => ({streamReply: mocks.streamReply}));

const RESEARCH: CommandCall = {name: "research", description: "Researches a topic.", body: {type: "markdown-and-files", value: {text: "batteries", files: []}}};

const running = (job: string, retryAfter = 1) => ({success: true, status: "running", job, retryAfter});

const contextWith = (chatLog: ChatMessage[] = [], models = [{name: "llama3"}, {name: "gemma"}]) => ({
    latest: {current: {chatLog, selectedModel: "llama3", models, llmSettingsMap: {}, modelContextMap: {}, promptMessage: ""}},
    pendingReplyId: {current: undefined as string | undefined},
    setChatLog: vi.fn((params: {sender?: string}) => (params.sender ? "reply-1" : undefined)),
    setIsLLMResponding: vi.fn(),
    setMessage: vi.fn(),
    setContextUsage: vi.fn(),
    runs: new Map(),
});

const asContext = (context: ReturnType<typeof contextWith>) => context as unknown as RunContext;

const sent = (type: string) => mocks.send.mock.calls.filter(([message]) => message.type === type).map(([message]) => message);

describe("an Agentic Signal command run", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        mocks.send.mockReset();
        mocks.streamReply.mockReset();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("starts with a running message, checks the job when Agentic Signal says, and answers from the result", async () => {
        const context = contextWith();

        mocks.send.mockResolvedValueOnce(running("j1", 2)).mockResolvedValueOnce({success: true, status: "done", result: {papers: 3}});
        await startCommandRun(asContext(context), RESEARCH, "batteries", true);

        expect(context.setChatLog).toHaveBeenCalledWith(expect.objectContaining({
            sender: "ScribePal",
            loading: true,
            commandRun: expect.objectContaining({command: "research", model: "llama3"}) as object,
        }));
        expect(context.pendingReplyId.current).toBe("reply-1");
        expect(context.setMessage).toHaveBeenCalledWith("");
        expect(context.setChatLog).toHaveBeenCalledWith(expect.objectContaining({messageId: "reply-1", commandRun: expect.objectContaining({job: "j1"}) as object}));

        await vi.advanceTimersByTimeAsync(1999);
        expect(sent(MESSAGE_TYPES.CHECK_COMMAND), "not before Agentic Signal's retry time").toEqual([]);
        await vi.advanceTimersByTimeAsync(1);
        expect(sent(MESSAGE_TYPES.CHECK_COMMAND)).toEqual([{type: MESSAGE_TYPES.CHECK_COMMAND, job: "j1"}]);

        const [, conversation, messageId, options] = mocks.streamReply.mock.calls[0];

        expect(messageId).toBe("reply-1");
        expect(options.model).toBe("llama3");
        expect(conversation.at(-1)?.content).toContain("{\"papers\":3}");
        expect(context.runs.size, "no longer followed").toBe(0);
    });

    it("keeps a result's cards to draw, and shows them even without a model to answer", async () => {
        const chart = {card: "chart", data: {labels: ["Mon"], data: [1]}};
        const context = contextWith();

        mocks.send.mockResolvedValue({success: true, status: "done", result: ["It rose.", chart]});
        await startCommandRun(asContext(context), RESEARCH, "batteries", false);
        expect(context.setChatLog).toHaveBeenLastCalledWith(expect.objectContaining({commandResults: expect.objectContaining({cards: [chart]}) as object}));
        expect(mocks.streamReply.mock.calls[0][1].at(-1)?.content).toContain("The user already sees these numbers as a chart");

        context.latest.current.selectedModel = "";
        await startCommandRun(asContext(context), RESEARCH, "batteries", false);
        expect(context.setChatLog).toHaveBeenLastCalledWith(expect.objectContaining({
            text: expect.stringMatching(/^ScribePal: It rose\./) as string,
            commandResults: expect.objectContaining({cards: [chart]}) as object,
        }));
    });

    it.each([
        ["asks to keep the sources of a result with links", "Bees dance: https://example.com/dance", true],
        ["doesn't ask for sources when only the request has a link", "The page couldn't be opened.", false],
    ])("%s, also after a reload", async (_, result, asksForSources) => {
        const context = contextWith();

        mocks.send.mockResolvedValueOnce({success: true, status: "done", result});
        await startCommandRun(asContext(context), RESEARCH, "https://example.com/bees", false);

        const stored = JSON.parse(JSON.stringify(context.setChatLog.mock.lastCall?.[0])) as ChatMessage;

        resumeCommandRuns(asContext(contextWith([{...stored, id: "reply-1", sender: "ScribePal"}])));

        const prompts = mocks.streamReply.mock.calls.map(([, conversation]) => conversation[0].content);

        expect(prompts.map((prompt) => prompt.includes("keeping any sources"))).toEqual([asksForSources, asksForSources]);
    });

    it("says when a command finished without a result, and stops", async () => {
        const context = contextWith();

        mocks.send.mockResolvedValueOnce({success: true, status: "done", result: "  "});
        await startCommandRun(asContext(context), RESEARCH, "batteries", false);

        expect(context.setChatLog).toHaveBeenLastCalledWith(expect.objectContaining({text: "ScribePal: /research finished without a result.", messageId: "reply-1"}));
        expect(context.setIsLLMResponding).toHaveBeenCalledWith(false);
        expect(mocks.streamReply).not.toHaveBeenCalled();
    });

    it("says why it failed: a job Agentic Signal no longer knows, or its error", async () => {
        const context = contextWith();
        const failure = {success: false, code: "workflow_error", error: "The LLM node failed."};

        mocks.send.mockResolvedValueOnce(running("j1")).mockResolvedValueOnce({success: false, code: "not_found", error: "unknown job"});
        await startCommandRun(asContext(context), RESEARCH, "batteries", false);
        await vi.advanceTimersByTimeAsync(1000);
        expect(context.setChatLog).toHaveBeenLastCalledWith({text: `ScribePal: ${commandLostText("research")}`, messageId: "reply-1"});

        mocks.send.mockResolvedValueOnce(failure);
        await startCommandRun(asContext(context), RESEARCH, "batteries", false);
        expect(context.setChatLog).toHaveBeenLastCalledWith({text: `ScribePal: ${commandFailureText("research", failure)}`, messageId: "reply-1"});
        expect(context.setIsLLMResponding).toHaveBeenCalledWith(false);
    });

    it("cancels the job, and stops checking, once the run is cancelled", async () => {
        const context = contextWith();

        mocks.send.mockResolvedValueOnce(running("j1")).mockResolvedValue(undefined);
        await startCommandRun(asContext(context), RESEARCH, "batteries", false);

        expect(cancelCommandRun(asContext(context), "reply-1")).toBe(true);
        expect(sent(MESSAGE_TYPES.CANCEL_COMMAND)).toEqual([{type: MESSAGE_TYPES.CANCEL_COMMAND, job: "j1"}]);
        expect(cancelCommandRun(asContext(context), "reply-1"), "nothing left to cancel").toBe(false);

        await vi.advanceTimersByTimeAsync(5000);
        expect(sent(MESSAGE_TYPES.CHECK_COMMAND)).toEqual([]);
    });

    it("is answered by the model it was sent to, unless that model has been deleted since", () => {
        const run = {command: "research", description: "", request: "", model: "gemma"};

        expect(modelFor(asContext(contextWith()), run)).toBe("gemma");
        expect(modelFor(asContext(contextWith([], [{name: "llama3"}])), run)).toBe("llama3");
        expect(modelFor(asContext(contextWith([], [])), run), "no list yet: trusted").toBe("gemma");
    });

    it("resumes after a reload: writes a reply from its result again, follows a job again, says a run without a job was cut off", async () => {
        const run = {command: "research", description: "", request: "batteries", model: "llama3"};
        const context = contextWith([
            {id: "a", sender: "user", text: "/research batteries"},
            {id: "b", sender: "ScribePal", text: "ScribePal: ", loading: true, commandRun: run, commandResults: {label: "Results of /research", content: "RESULTS"}},
            {id: "c", sender: "ScribePal", text: "…", loading: true, commandRun: {...run, job: "j9"}},
            {id: "d", sender: "ScribePal", text: "…", loading: true, commandRun: run},
            {id: "e", sender: "ScribePal", text: "done", commandRun: run},
        ]);

        mocks.send.mockResolvedValue(running("j9"));
        resumeCommandRuns(asContext(context));
        await vi.advanceTimersByTimeAsync(0);

        expect(mocks.streamReply.mock.calls.map(([, , messageId]) => messageId)).toEqual(["b"]);
        expect(sent(MESSAGE_TYPES.CHECK_COMMAND)).toEqual([{type: MESSAGE_TYPES.CHECK_COMMAND, job: "j9"}]);
        expect(context.setChatLog).toHaveBeenCalledWith({text: `ScribePal: ${commandInterruptedText("research")}`, messageId: "d"});
        expect(context.runs.has("c")).toBe(true);
    });
});
