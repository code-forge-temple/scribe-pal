/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/
// @vitest-environment jsdom

import React from "react";
import {describe, expect, it, vi} from "vitest";
import {render, screen} from "@testing-library/react";
import {ChatMessage} from "../../../../utils/types";
import {ChatLog} from "./ChatLog";

// jsdom has none.
vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn();
    disconnect = vi.fn();
});

const NO_ANSWER = "The model gave no answer.";
const ONLY_THINKING = "The reply ended while the model was still thinking.";

const show = (reply: Partial<ChatMessage>, isResponding = false) => render(
    <ChatLog
        messages={[{id: "u1", sender: "user", text: "hi"}, {id: "a1", sender: "ScribePal", text: "ScribePal: ", ...reply}]}
        isMinimized={false}
        isResponding={isResponding}
        onDeleteMessage={vi.fn()}
        onCopyMessage={vi.fn()}
        onResendMessage={vi.fn()}
        onShareMessageHistory={vi.fn()}
        commandNames={[]}
        onRunSuggestion={vi.fn()}
        onSkipSuggestion={vi.fn()}
        onViewAttachment={vi.fn()}
    />
);

describe("a reply without text", () => {
    it("says the model gave no answer, blank lines being none", () => {
        show({text: "\n\n"});

        expect(screen.getByText(NO_ANSWER)).toBeInTheDocument();
    });

    it("says it ended in its thinking when there is some", () => {
        show({thinking: "Let me see…"});

        expect(screen.getByText(ONLY_THINKING)).toBeInTheDocument();
        expect(screen.queryByText(NO_ANSWER)).not.toBeInTheDocument();
    });

    it("says nothing while the reply is on its way, nor once it has text", () => {
        const waiting = show({loading: true}, true);

        expect(screen.queryByText(NO_ANSWER)).not.toBeInTheDocument();
        waiting.unmount();

        const streaming = show({text: ""}, true);

        expect(screen.queryByText(NO_ANSWER)).not.toBeInTheDocument();
        streaming.unmount();

        show({text: "Hello."});
        expect(screen.queryByText(NO_ANSWER)).not.toBeInTheDocument();
    });
});
