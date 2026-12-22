/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import {beforeEach, describe, expect, it, vi} from "vitest";
import {act, renderHook, waitFor} from "@testing-library/react";
import type {TabData} from "../utils/storageHelper";
import {updateChatBoxStorage} from "../utils/tabStorage";
import {usePersistentState} from "./usePersistentState";

const loading = vi.hoisted(() => ({} as {finish: (tab: TabData) => void; fail: (error: Error) => void}));

vi.mock("../privilegedAPIs/privilegedAPIs", () => ({
    polyfillGetTabStorage: vi.fn(() => new Promise<TabData>((resolve, reject) => {
        loading.finish = resolve;
        loading.fail = reject;
    })),
}));

vi.mock("../utils/tabStorage", () => ({updateChatBoxStorage: vi.fn(async () => {})}));

const written = () => {
    const box: Record<string, unknown> = {};

    for (const [, mutate] of vi.mocked(updateChatBoxStorage).mock.calls) mutate(box);

    return box;
};

describe("a chat box's saved value", () => {
    beforeEach(() => {
        vi.mocked(updateChatBoxStorage).mockClear();
    });

    it("isn't overwritten with the default while it loads", async () => {
        const {result} = renderHook(() => usePersistentState("promptMessage", "", {tabId: 1, chatBoxId: "a"}));

        expect(updateChatBoxStorage).not.toHaveBeenCalled();

        loading.finish({chatBoxes: {a: {promptMessage: "Answer briefly."}}});

        await waitFor(() => expect(result.current[0]).toBe("Answer briefly."));
        expect(written()).toEqual({promptMessage: "Answer briefly."});
    });

    it("keeps the default when storage can't be read, and still saves what changes", async () => {
        const {result} = renderHook(() => usePersistentState("promptMessage", "", {tabId: 1, chatBoxId: "a"}));

        loading.fail(new Error("storage unavailable"));

        await waitFor(() => expect(result.current[2]).toBe(true));
        act(() => result.current[1]("Be brief."));

        await waitFor(() => expect(written()).toEqual({promptMessage: "Be brief."}));
    });
});
