/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import {act, renderHook, waitFor} from "@testing-library/react";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {MESSAGE_TYPES} from "../../../../common/constants";
import {useModelList} from "./useModelList";

type Listener = (message: {type?: string}) => void;

const mocks = vi.hoisted(() => ({
    send: vi.fn<(message: {type: string; model?: string}) => Promise<unknown>>(),
    listeners: new Set<Listener>(),
}));

vi.mock("../../../privilegedAPIs/privilegedAPIs", () => ({polyfillRuntimeSendMessage: mocks.send}));
vi.mock("../../../../common/browser", () => ({browser: {runtime: {onMessage: {
    addListener: (listener: Listener) => mocks.listeners.add(listener),
    removeListener: (listener: Listener) => mocks.listeners.delete(listener),
}}}}));

const listed = (...names: string[]) => ({success: true, models: names.map((name) => ({name}))});

const fetches = () => mocks.send.mock.calls.filter(([message]) => message.type === MESSAGE_TYPES.FETCH_MODELS).length;

const open = () => {
    const notify = vi.fn();
    const onDeleted = vi.fn();
    const hook = renderHook(() => useModelList({notify, onDeleted}));

    return {...hook, notify, onDeleted};
};

describe("the chat box's model list", () => {
    beforeEach(() => {
        mocks.send.mockReset();
        mocks.send.mockResolvedValue(listed("llama3:latest", "gemma:2b"));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("is fetched on opening, and again when Ollama's host changes", async () => {
        const {result} = open();

        await waitFor(() => expect(result.current.models.map(({name}) => name)).toEqual(["llama3:latest", "gemma:2b"]));

        act(() => mocks.listeners.forEach((listener) => listener({type: MESSAGE_TYPES.ACTION_OLLAMA_HOST_UPDATED})));
        act(() => mocks.listeners.forEach((listener) => listener({type: MESSAGE_TYPES.ACTION_UPDATE_THEME})));
        await waitFor(() => expect(fetches()).toBe(2));
    });

    it("says why when the models can't be fetched, and lists none", async () => {
        mocks.send.mockResolvedValueOnce({success: false, error: "connection refused"});

        const {result, notify} = open();

        await waitFor(() => expect(notify).toHaveBeenCalledWith("Error fetching models: connection refused"));
        expect(result.current.models).toEqual([]);

        mocks.send.mockResolvedValueOnce(undefined);
        act(() => result.current.fetchModels());
        await waitFor(() => expect(notify).toHaveBeenCalledWith("No models received from service worker."));
    });

    it("deletes a model once confirmed, then fetches the list again; a failure says so", async () => {
        const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
        const {result, notify, onDeleted} = open();

        await waitFor(() => expect(fetches()).toBe(1));
        act(() => result.current.deleteModel("gemma:2b"));
        expect(mocks.send).not.toHaveBeenCalledWith({type: MESSAGE_TYPES.DELETE_MODEL, model: "gemma:2b"});

        confirm.mockReturnValue(true);
        mocks.send.mockResolvedValueOnce({success: true, reply: "deleted"});
        act(() => result.current.deleteModel("gemma:2b"));
        await waitFor(() => expect(onDeleted).toHaveBeenCalledWith("gemma:2b"));
        await waitFor(() => expect(fetches()).toBe(2));

        mocks.send.mockResolvedValueOnce({success: false, error: "model in use"});
        act(() => result.current.deleteModel("llama3:latest"));
        await waitFor(() => expect(notify).toHaveBeenCalledWith("Failed to delete model: model in use"));
    });

    it("watches the list while a model downloads, until it's listed with its tag", async () => {
        vi.useFakeTimers({shouldAdvanceTime: true});

        const {result} = open();

        await waitFor(() => expect(fetches()).toBe(1));
        act(() => result.current.pollForNewModel("phi3"));

        await act(() => vi.advanceTimersByTimeAsync(2000));
        expect(fetches()).toBe(2);

        mocks.send.mockResolvedValue(listed("llama3:latest", "phi3:latest"));
        await act(() => vi.advanceTimersByTimeAsync(2000));
        await act(() => vi.advanceTimersByTimeAsync(6000));
        expect(fetches(), "no checks once it's listed").toBe(3);
        expect(result.current.models.map(({name}) => name)).toContain("phi3:latest");
    });
});
