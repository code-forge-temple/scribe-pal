/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {MESSAGE_TYPES} from "../../../common/constants";
import {AttachedFile, ChatMessage} from "../../utils/types";
import {copyMessage, deleteMessage, MessageContext, resendMessage, runSuggestion, shareMessageHistory, skipSuggestion} from "./messageActions";

const mocks = vi.hoisted(() => ({
    send: vi.fn<(message: {type: string}) => Promise<unknown>>(),
    sendChat: vi.fn<(context: unknown, text: string, fromInput: boolean, files: AttachedFile[]) => Promise<void>>(),
    respondTo: vi.fn<(context: unknown, history: ChatMessage[], userMessage: ChatMessage, options: object) => void>(),
}));

vi.mock("../../privilegedAPIs/privilegedAPIs", () => ({polyfillRuntimeSendMessage: mocks.send}));
vi.mock("./sendChat", () => ({sendChat: mocks.sendChat, respondTo: mocks.respondTo}));

const REPORT: AttachedFile = {id: "f1", name: "report.txt", mimeType: "text/plain", size: 4, kind: "text"};
const NOTES: AttachedFile = {id: "f2", name: "notes.txt", mimeType: "text/plain", size: 5, kind: "text"};

const LOG: ChatMessage[] = [
    {id: "u1", sender: "user", text: "Summarize @attached-files", attachments: [REPORT]},
    {id: "a1", sender: "ScribePal", text: "ScribePal: A short report."},
    {id: "s1", sender: "ScribePal", text: "", modelSwitch: {model: "gemma", previousModel: "llama3"}},
    {id: "u2", sender: "user", text: "And now?"},
    {id: "a2", sender: "ScribePal", text: "ScribePal: ", loading: true},
];

const contextWith = ({isLLMResponding = false, chatLog = LOG, cancelledRun = false} = {}) => ({
    latest: {current: {chatLog, selectedModel: "llama3", models: [], llmSettingsMap: {}, modelContextMap: {}, promptMessage: ""}},
    pendingReplyId: {current: "a2" as string | undefined},
    setChatLog: vi.fn(),
    setIsLLMResponding: vi.fn(),
    setMessage: vi.fn(),
    setContextUsage: vi.fn(),
    editChatLog: vi.fn<(edit: (log: ChatMessage[]) => ChatMessage[]) => void>(),
    releaseFilesOf: vi.fn(),
    cancelCommandRun: vi.fn(() => cancelledRun),
    attachedFiles: [NOTES],
    isLLMResponding,
});

const asContext = (context: ReturnType<typeof contextWith>) => context as unknown as MessageContext;

const edited = (context: ReturnType<typeof contextWith>) => context.editChatLog.mock.calls[0][0](context.latest.current.chatLog);

describe("a message's actions", () => {
    beforeEach(() => {
        mocks.send.mockReset().mockResolvedValue(undefined);
        mocks.sendChat.mockReset().mockResolvedValue(undefined);
        mocks.respondTo.mockReset();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("deleting the reply in progress stops it, releases its files and clears the context count", () => {
        const context = contextWith({isLLMResponding: true});

        deleteMessage(asContext(context), "a2");

        expect(mocks.send).toHaveBeenCalledWith({type: MESSAGE_TYPES.ABORT_AI_RESPONSE});
        expect(context.setIsLLMResponding).toHaveBeenCalledWith(false);
        expect(context.releaseFilesOf).toHaveBeenCalledWith([LOG[4]], LOG.slice(0, 4));
        expect(edited(context).map(({id}) => id)).toEqual(["u1", "a1", "s1", "u2"]);
        expect(context.setContextUsage).toHaveBeenCalledWith({model: "", promptTokens: 0, replyTokens: 0});
    });

    it("deleting a command run cancels the run without stopping Ollama's streams", () => {
        const context = contextWith({isLLMResponding: true, cancelledRun: true});

        deleteMessage(asContext(context), "a2");

        expect(context.cancelCommandRun).toHaveBeenCalledWith("a2");
        expect(mocks.send).not.toHaveBeenCalled();
        expect(context.setIsLLMResponding).toHaveBeenCalledWith(false);
    });

    it("deleting another message while a reply streams leaves the reply running", () => {
        const context = contextWith({isLLMResponding: true});

        deleteMessage(asContext(context), "u2");

        expect(mocks.send).not.toHaveBeenCalled();
        expect(context.setIsLLMResponding).not.toHaveBeenCalled();
        expect(edited(context).map(({id}) => id)).toEqual(["u1", "a1", "s1", "a2"]);
    });

    it("deleting the only message before a model switch drops the switch too", () => {
        const context = contextWith({chatLog: [LOG[0], LOG[2], LOG[3]]});

        deleteMessage(asContext(context), "u1");

        expect(edited(context).map(({id}) => id)).toEqual(["u2"]);
    });

    it("a suggestion's @attached-files passes on the files the chat last sent, not those attached now", () => {
        const context = contextWith();

        runSuggestion(asContext(context), "/research @attached-files");

        expect(mocks.sendChat).toHaveBeenCalledWith(context, "/research @attached-files", false, [REPORT]);
    });

    it("a suggestion with @attached-files in a chat that sent no files says so and sends nothing", () => {
        const context = contextWith({chatLog: [{id: "u1", sender: "user", text: "hi"}]});

        runSuggestion(asContext(context), "/research @attached-files");

        expect(mocks.sendChat).not.toHaveBeenCalled();
        expect(context.setChatLog).toHaveBeenCalledWith(expect.objectContaining({text: expect.stringContaining("No message in this chat sent files") as string}));
    });

    it("a suggestion in a chat that sent no files goes with the files attached now", () => {
        const context = contextWith({chatLog: [{id: "u1", sender: "user", text: "hi"}]});

        runSuggestion(asContext(context), "/research batteries");

        expect(mocks.sendChat).toHaveBeenCalledWith(context, "/research batteries", false, [NOTES]);
    });

    it("a suggestion waits while a reply is in progress", () => {
        runSuggestion(asContext(contextWith({isLLMResponding: true})), "/research batteries");

        expect(mocks.sendChat).not.toHaveBeenCalled();
    });

    it("skipping a suggestion marks only its message", () => {
        const context = contextWith();

        skipSuggestion(asContext(context), "a1");

        expect(edited(context).filter((msg) => msg.suggestionSkipped).map(({id}) => id)).toEqual(["a1"]);
    });

    it("re-sending answers a user message again from the history before it", () => {
        const context = contextWith();

        resendMessage(asContext(context), 3);

        expect(mocks.respondTo).toHaveBeenCalledWith(context, LOG.slice(0, 3), LOG[3], {resendIndex: 3, clearInput: false});
    });

    it("re-sending skips a reply, a missing message, and any message while a reply is in progress", () => {
        resendMessage(asContext(contextWith()), 1);
        resendMessage(asContext(contextWith()), 9);
        resendMessage(asContext(contextWith({isLLMResponding: true})), 3);

        expect(mocks.respondTo).not.toHaveBeenCalled();
    });

    it("copying leaves out the name in front of a reply, and copies nothing for a message that is gone", () => {
        const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);

        vi.stubGlobal("navigator", {clipboard: {writeText}});

        copyMessage(LOG, "a1");
        copyMessage(LOG, "gone");

        expect(writeText.mock.calls).toEqual([["A short report."], [""]]);
    });

    it("sharing copies the conversation up to the message, without switches or a reply in progress", async () => {
        const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);

        vi.stubGlobal("navigator", {clipboard: {writeText}});
        vi.spyOn(console, "log").mockImplementation(() => undefined);

        shareMessageHistory(LOG, 4);
        await Promise.resolve();

        expect(writeText).toHaveBeenCalledWith("**You:**\nSummarize @attached-files\n\n---\n\n**ScribePal:**\nA short report.\n\n---\n\n**You:**\nAnd now?");
    });
});
