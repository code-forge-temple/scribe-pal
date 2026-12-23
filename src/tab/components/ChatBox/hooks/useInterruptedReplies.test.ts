/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import {renderHook} from "@testing-library/react";
import {describe, expect, it, vi} from "vitest";
import type {ChatMessage} from "../../../utils/types";
import type {ChatSession} from "../session";
import {REPLY_INTERRUPTED, useInterruptedReplies} from "./useInterruptedReplies";

const RUN = {command: "research", description: "", request: "batteries", model: "llama3"};

const SAVED: ChatMessage[] = [
    {id: "a", sender: "user", text: "hi"},
    {id: "b", sender: "ScribePal", text: "ScribePal: hello"},
    {id: "c", sender: "ScribePal", text: "ScribePal: ", loading: true},
    {id: "d", sender: "ScribePal", text: "…", loading: true, commandRun: RUN},
];

const open = () => {
    const latest = {current: {chatLog: [] as ChatMessage[]}};
    const setChatLog = vi.fn();
    const hook = renderHook(
        ({isLoaded}) => useInterruptedReplies({latest, setChatLog} as unknown as ChatSession, isLoaded),
        {initialProps: {isLoaded: false}}
    );

    return {latest, setChatLog, load: () => hook.rerender({isLoaded: true}), rerender: () => hook.rerender({isLoaded: true})};
};

describe("replies a reload cut off", () => {
    it("say so once the saved chat has loaded; a command's run is left to resume", () => {
        const {latest, setChatLog, load} = open();

        expect(setChatLog).not.toHaveBeenCalled();

        latest.current.chatLog = SAVED;
        load();

        expect(setChatLog).toHaveBeenCalledExactlyOnceWith({text: `ScribePal: ${REPLY_INTERRUPTED}`, messageId: "c"});
    });

    it("don't include a reply asked for since", () => {
        const {latest, setChatLog, load, rerender} = open();

        load();
        latest.current.chatLog = [{id: "new", sender: "ScribePal", text: "ScribePal: ", loading: true}];
        rerender();

        expect(setChatLog).not.toHaveBeenCalled();
    });
});
