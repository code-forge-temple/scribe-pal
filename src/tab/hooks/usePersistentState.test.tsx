/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import {describe, expect, it, vi} from "vitest";
import {renderHook, waitFor} from "@testing-library/react";
import type {TabData} from "../utils/storageHelper";
import {updateChatBoxStorage} from "../utils/tabStorage";
import {usePersistentState} from "./usePersistentState";

let finishLoading: (tab: TabData) => void = () => {};

vi.mock("../privilegedAPIs/privilegedAPIs", () => ({
    polyfillGetTabStorage: vi.fn(() => new Promise<TabData>((resolve) => { finishLoading = resolve; })),
}));

vi.mock("../utils/tabStorage", () => ({updateChatBoxStorage: vi.fn(async () => {})}));

describe("a chat box's saved value", () => {
    it("isn't overwritten with the default while it loads", async () => {
        const {result} = renderHook(() => usePersistentState("promptMessage", "", {tabId: 1, chatBoxId: "a"}));

        expect(updateChatBoxStorage).not.toHaveBeenCalled();

        finishLoading({chatBoxes: {a: {promptMessage: "Answer briefly."}}});

        await waitFor(() => expect(result.current[0]).toBe("Answer briefly."));

        const written: Record<string, unknown> = {};

        for (const [, mutate] of vi.mocked(updateChatBoxStorage).mock.calls) mutate(written);

        expect(written).toEqual({promptMessage: "Answer briefly."});
    });
});
