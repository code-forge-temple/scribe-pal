/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import React from "react";
import {beforeEach, describe, expect, it, vi} from "vitest";
import {render, screen, waitFor} from "@testing-library/react";
import {MESSAGE_TYPES} from "../../../../../common/constants";
import {polyfillRuntimeSendMessage} from "../../../../privilegedAPIs/privilegedAPIs";
import {MODEL_CONTEXT_STORAGE_KEY} from "../../../../utils/modelContext";
import {ContextGauge} from "./ContextGauge";

const stored: Record<string, unknown> = {};

vi.mock("../../../../privilegedAPIs/privilegedAPIs", () => ({
    polyfillRuntimeSendMessage: vi.fn(),
    polyfillStorageLocalGet: vi.fn(async (key: string) => (key in stored ? {[key]: stored[key]} : {})),
    polyfillStorageLocalSet: vi.fn(async (items: Record<string, unknown>) => { Object.assign(stored, items); }),
    polyfillStorageOnChanged: () => () => undefined,
}));

const ask = vi.mocked(polyfillRuntimeSendMessage);

const usage = () => screen.getByTitle(/^Context:/).title;

describe("the context gauge", () => {
    beforeEach(() => {
        for (const key of Object.keys(stored)) delete stored[key];

        ask.mockReset();
        ask.mockResolvedValue({success: true, contextLength: 200000});
    });

    it("asks once for a cloud model's size, which nothing else had looked up", async () => {
        const {unmount} = render(<ContextGauge modelName="glm-5.3-flash:cloud" usedTokens={50000} />);

        await waitFor(() => expect(usage()).toContain(`Context: ${(50000).toLocaleString()} / ${(200000).toLocaleString()} tokens (25%)`));
        expect(ask).toHaveBeenCalledExactlyOnceWith({type: MESSAGE_TYPES.FETCH_MODEL_CONTEXT_LENGTH, model: "glm-5.3-flash:cloud"});
        expect(stored[MODEL_CONTEXT_STORAGE_KEY]).toEqual({"glm-5.3-flash:cloud": 200000});
        unmount();

        render(<ContextGauge modelName="glm-5.3-flash:cloud" usedTokens={50000} />);
        await waitFor(() => expect(usage()).toContain("25%"));
        expect(ask).toHaveBeenCalledOnce();
    });

    it("keeps nothing of a failed lookup, so that it's tried again", async () => {
        ask.mockResolvedValue({success: false, error: "down"});
        render(<ContextGauge modelName="glm-5.3-flash:cloud" usedTokens={50000} />);

        await waitFor(() => expect(ask).toHaveBeenCalledOnce());
        expect(usage()).toContain("window size unknown");
        expect(stored).toEqual({});
    });

    it("doesn't ask for a local model, whose size is the one set or Ollama's default", async () => {
        render(<ContextGauge modelName="llama3.2:3b" usedTokens={1024} />);
        await new Promise((resolve) => setTimeout(resolve, 50));

        expect(ask).not.toHaveBeenCalled();
    });
});
