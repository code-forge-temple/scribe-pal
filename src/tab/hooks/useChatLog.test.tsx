/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import {describe, expect, it, vi} from "vitest";
import {act, renderHook, waitFor} from "@testing-library/react";
import type {TabData} from "../utils/storageHelper";
import {updateChatBoxStorage} from "../utils/tabStorage";
import {useChatLog} from "./useChatLog";

const loading = vi.hoisted(() => ({} as {finish: (tab: TabData) => void}));

vi.mock("../privilegedAPIs/privilegedAPIs", () => ({
    polyfillGetTabStorage: vi.fn(() => new Promise<TabData>((resolve) => { loading.finish = resolve; })),
}));

vi.mock("../utils/tabStorage", () => ({updateChatBoxStorage: vi.fn(async () => {})}));

describe("a chat box's saved conversation", () => {
    it("isn't replaced by a notice that arrives while it loads; the notice follows it", async () => {
        const {result} = renderHook(() => useChatLog({tabId: 1, chatBoxId: "a"}));

        act(() => { result.current.setChatLog({text: "ScribePal: Error fetching models", sender: "ScribePal"}); });

        expect(updateChatBoxStorage).not.toHaveBeenCalled();

        loading.finish({chatBoxes: {a: {chatBoxChatLog: [{id: "m1", sender: "user", text: "an earlier question"}]}}});

        await waitFor(() => expect(result.current.chatLog.map((message) => message.text)).toEqual(["an earlier question", "ScribePal: Error fetching models"]));

        const box: Record<string, unknown> = {};

        for (const [, mutate] of vi.mocked(updateChatBoxStorage).mock.calls) mutate(box);

        expect((box.chatBoxChatLog as {text: string}[]).map((message) => message.text)).toEqual(["an earlier question", "ScribePal: Error fetching models"]);
    });
});
