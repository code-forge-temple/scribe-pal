/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import {act, renderHook, waitFor} from "@testing-library/react";
import {beforeEach, describe, expect, it, vi} from "vitest";
import {MESSAGE_TYPES} from "../../../../common/constants";
import {COMMANDS_CHECKING} from "../../../utils/agenticSignal";
import {useCommandList} from "./useCommandList";

type Listener = (message: {type?: string}) => void;

const mocks = vi.hoisted(() => ({
    send: vi.fn<(message: {type: string}) => Promise<unknown>>(),
    listeners: new Set<Listener>(),
}));

vi.mock("../../../privilegedAPIs/privilegedAPIs", () => ({polyfillRuntimeSendMessage: mocks.send}));
vi.mock("../../../../common/browser", () => ({browser: {runtime: {onMessage: {
    addListener: (listener: Listener) => mocks.listeners.add(listener),
    removeListener: (listener: Listener) => mocks.listeners.delete(listener),
}}}}));

const RESEARCH = {command: "research", description: "Researches a topic."};

describe("the chat box's command list", () => {
    beforeEach(() => {
        mocks.send.mockReset();
        mocks.send.mockResolvedValue({success: true, commands: [RESEARCH]});
    });

    it("is fetched on opening, as the / menu's suggestions and the names a suggestion card can run", async () => {
        const {result} = renderHook(() => useCommandList(""));

        expect(result.current.notice, "until the first answer").toBe(COMMANDS_CHECKING);

        await waitFor(() => expect(result.current.names).toEqual(["research"]));
        expect(result.current.suggestions).toEqual([{value: "/research", description: "Researches a topic."}]);
        expect(result.current.notice).toBeUndefined();
    });

    it("lists none with Agentic Signal's error as the notice, or no notice when nothing answers", async () => {
        mocks.send.mockResolvedValueOnce({success: false, code: "unreachable", error: "Can't reach Agentic Signal."});

        const {result} = renderHook(() => useCommandList(""));

        await waitFor(() => expect(result.current.notice).toBe("No commands available: Can't reach Agentic Signal."));
        expect(result.current.commands).toEqual([]);

        mocks.send.mockRejectedValueOnce(new Error("context gone"));
        await act(() => result.current.fetchCommands());
        expect(result.current.notice).toBeUndefined();
    });

    it("is fetched again once the message starts with /, and when Agentic Signal's settings change", async () => {
        const {rerender} = renderHook(({message}) => useCommandList(message), {initialProps: {message: "hi"}});

        await waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1));

        rerender({message: "/"});
        rerender({message: "/res"});
        await waitFor(() => expect(mocks.send, "once on starting with /, not on every letter after it").toHaveBeenCalledTimes(2));

        act(() => mocks.listeners.forEach((listener) => listener({type: MESSAGE_TYPES.ACTION_AGENTIC_SIGNAL_UPDATED})));
        act(() => mocks.listeners.forEach((listener) => listener({type: MESSAGE_TYPES.ACTION_OLLAMA_HOST_UPDATED})));
        await waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(3));
    });
});
