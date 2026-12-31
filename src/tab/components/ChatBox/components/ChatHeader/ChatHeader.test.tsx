/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

// @vitest-environment jsdom
import React from "react";
import {expect, it, vi} from "vitest";
import {render, screen, within} from "@testing-library/react";
import type {LlmModel} from "../../../../services/ollamaService/types";
import {ChatHeader} from "./ChatHeader";

vi.mock("../../../../../common/browser", () => ({browser: {runtime: {onMessage: {addListener: () => {}, removeListener: () => {}}}}}));
vi.mock("../../../../privilegedAPIs/privilegedAPIs", () => ({polyfillRuntimeConnect: () => {}, polyfillStorageLocalGet: () => Promise.resolve({})}));
vi.mock("../LlmSettingsModal", () => ({LlmSettingsModal: () => null}));

const nothing = () => {};

const header = (selectedModel: string, names: string[]) => (
    <ChatHeader
        selectedModel={selectedModel}
        models={names.map((name) => ({name}) as LlmModel)}
        isMinimized={false}
        onModelSelect={nothing}
        onMinimize={nothing}
        onNewModel={nothing}
        onError={nothing}
        onModelsRefresh={nothing}
        onModelDelete={nothing}
        onClose={nothing}
        openDialog={null}
        onOpenDialog={nothing}
    />
);

const list = () => screen.getByRole("combobox", {name: "Select model"});

it("shows the chat's model before the list arrives, and lists it once after", () => {
    const {rerender} = render(header("gemma4:31b", []));

    expect(list()).toHaveDisplayValue("gemma4:31b");

    rerender(header("gemma4:31b", ["gemma4:31b", "qwen3.5:4b"]));
    expect(list()).toHaveDisplayValue("gemma4:31b");
    expect(within(list()).getAllByRole("option", {name: "gemma4:31b"})).toHaveLength(1);
});

it("doesn't list the chat's model once Ollama's list is without it", () => {
    render(header("gemma4:31b", ["qwen3.5:4b"]));
    expect(within(list()).queryByRole("option", {name: "gemma4:31b"})).toBeNull();
});

it("asks for a model when the chat has none", () => {
    render(header("", ["gemma4:31b"]));
    expect(list()).toHaveDisplayValue("Select a model...");
});
