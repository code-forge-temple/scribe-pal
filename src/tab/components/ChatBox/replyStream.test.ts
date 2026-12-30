/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {beforeEach, describe, expect, it, vi} from "vitest";
import {FetchAiResponse, MessageData} from "../../utils/types";
import {streamReply} from "./replyStream";
import type {ChatSession} from "./session";

type Connect = {data: MessageData["fetchAIResponse"]; onMessage: (response: FetchAiResponse) => void; onDisconnect: () => void};

const connect = vi.hoisted(() => vi.fn<(params: Connect) => () => void>());

vi.mock("../../privilegedAPIs/privilegedAPIs", () => ({polyfillRuntimeConnect: connect}));

const session = () => ({
    latest: {current: {chatLog: [], selectedModel: "llama3", models: [], llmSettingsMap: {gemma: {temperature: 0.2}}, modelContextMap: {}, promptMessage: ""}},
    pendingReplyId: {current: undefined as string | undefined},
    stopReply: {current: undefined as (() => void) | undefined},
    setChatLog: vi.fn(),
    setIsLLMResponding: vi.fn(),
    setMessage: vi.fn(),
    setContextUsage: vi.fn(),
});

const CONVERSATION = [{role: "user", content: "hi"}];

const open = (options: Parameters<typeof streamReply>[3]) => {
    const chat = session();

    streamReply(chat as unknown as ChatSession, CONVERSATION, "reply-1", options);

    return {chat, ...connect.mock.calls[0][0]};
};

describe("streaming a reply", () => {
    beforeEach(() => {
        connect.mockClear();
    });

    it("asks with the conversation, the model's own settings, and the model's system prompt kept only when asked", () => {
        const {chat, data} = open({clearInput: false, model: "gemma"});

        expect(data).toEqual({type: "fetchAIResponse", messages: CONVERSATION, model: "gemma", temperature: 0.2});
        expect(chat.pendingReplyId.current).toBe("reply-1");

        connect.mockClear();
        expect(open({clearInput: false, keepModelSystem: true}).data).toEqual({type: "fetchAIResponse", messages: CONVERSATION, model: "llama3", keepModelSystem: true});
    });

    it("writes each part into the reply, saves the final one, and records its token counts", () => {
        const {chat, onMessage} = open({clearInput: true});

        onMessage({success: true, reply: "Hel", final: false, thinking: "hmm"});
        expect(chat.setChatLog).toHaveBeenLastCalledWith({text: "Hel", thinking: "hmm", messageId: "reply-1"}, false);
        expect(chat.setIsLLMResponding).not.toHaveBeenCalled();
        expect(chat.setMessage, "the input is cleared").toHaveBeenCalledWith("");

        onMessage({success: true, reply: "Hello", final: true, promptEvalCount: 50, evalCount: 9});
        expect(chat.setChatLog).toHaveBeenLastCalledWith({text: "Hello", thinking: undefined, messageId: "reply-1"}, true);
        expect(chat.setIsLLMResponding).toHaveBeenCalledWith(false);
        expect(chat.setContextUsage).toHaveBeenCalledWith({model: "llama3", promptTokens: 50, replyTokens: 9});
    });

    it("leaves out the time stamp a model copies to the start of its reply", () => {
        const {chat, onMessage} = open({clearInput: false});
        const shown = (reply: string, final = false) => {
            onMessage({success: true, reply, final});

            return (chat.setChatLog.mock.lastCall?.[0] as {text: string}).text;
        };

        expect(shown("[Thu 24 Dec 20")).toBe("");
        expect(shown("[Thu 24 Dec 2026, 22:10 GMT+2]\nTok")).toBe("Tok");
        expect(shown("[Thu 24 Dec 2026, 22:10 GMT+2]\nTokyo.", true)).toBe("Tokyo.");
    });

    it("puts a suggested command in the block the model left out, once the reply is complete", () => {
        const {chat, onMessage} = open({clearInput: false, commandNames: ["earthquake"]});
        const reply = "No live data.\n\n/earthquake quakes near Tokyo";

        onMessage({success: true, reply, final: false});
        expect(chat.setChatLog).toHaveBeenLastCalledWith(expect.objectContaining({text: reply}), false);

        onMessage({success: true, reply, final: true});
        expect(chat.setChatLog).toHaveBeenLastCalledWith(expect.objectContaining({text: "No live data.\n\n```command\n/earthquake quakes near Tokyo\n```"}), true);
    });

    it("keeps what stops the reply", () => {
        const close = vi.fn();

        connect.mockReturnValueOnce(close);
        open({clearInput: false}).chat.stopReply.current?.();

        expect(close).toHaveBeenCalledOnce();
    });

    it("clears the token counts when the model sent none", () => {
        const {chat, onMessage} = open({clearInput: false});

        onMessage({success: true, reply: "ok", final: true});
        expect(chat.setContextUsage).toHaveBeenCalledWith({model: "", promptTokens: 0, replyTokens: 0});
        expect(chat.setMessage).not.toHaveBeenCalled();
    });

    it("says so when the model fails, or when the port closes before the final part, but not after it", () => {
        const failing = open({clearInput: false});

        failing.onMessage({success: false, error: "model not found"});
        failing.onDisconnect();
        expect(failing.chat.setChatLog.mock.calls).toEqual([[{text: "ScribePal: Sorry, there was an error: model not found", messageId: "reply-1"}]]);
        expect(failing.chat.setIsLLMResponding).toHaveBeenCalledWith(false);

        connect.mockClear();

        const cut = open({clearInput: false});

        cut.onMessage({success: true, reply: "Hel", final: false});
        cut.onDisconnect();
        expect(cut.chat.setChatLog).toHaveBeenLastCalledWith(expect.objectContaining({
            text: expect.stringMatching(/^ScribePal: The connection closed before a response arrived\./) as string,
        }));
        expect(cut.chat.setIsLLMResponding).toHaveBeenCalledWith(false);
    });
});
