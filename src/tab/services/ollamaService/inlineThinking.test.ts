/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {joinThinking, splitInlineThinking} from "./inlineThinking";

describe("thinking written into the reply", () => {
    it("is taken out of MedGemma's markers, with its \"thought\" label", () => {
        expect(splitInlineThinking("<unused94>thought\nLook at the bones.<unused95>No fracture.", true))
            .toEqual({thinking: "Look at the bones.", reply: "No fracture."});
    });

    it("is taken out of a <think> block", () => {
        expect(splitInlineThinking("  <think>Step one.</think>\n\nThe answer.", true)).toEqual({thinking: "Step one.", reply: "The answer."});
    });

    it("stays thinking while the closing marker hasn't come, or when the reply was cut off inside it", () => {
        expect(splitInlineThinking("<think>Still going", false)).toEqual({thinking: "Still going", reply: ""});
        expect(splitInlineThinking("<think>Cut short", true)).toEqual({thinking: "Cut short", reply: ""});
        expect(splitInlineThinking("<unused94>thought Cut short", true)).toEqual({thinking: "Cut short", reply: ""});
    });

    it("is none when MedGemma opens a complete answer with its marker alone", () => {
        expect(splitInlineThinking("<unused94>Thought patterns vary.", true)).toEqual({thinking: "", reply: "Thought patterns vary."});
        expect(splitInlineThinking("<unused94>thought-provoking question.", true)).toEqual({thinking: "", reply: "thought-provoking question."});
    });

    it("holds back what could be the start of a marker until more arrives", () => {
        expect(splitInlineThinking("<thi", false)).toEqual({thinking: "", reply: ""});
        expect(splitInlineThinking("<thi", true)).toEqual({thinking: "", reply: "<thi"});
    });

    it("isn't looked for past the reply's start", () => {
        expect(splitInlineThinking("Use <think> tags like this.", true)).toEqual({thinking: "", reply: "Use <think> tags like this."});
    });
});

describe("joined thinking", () => {
    it("puts the server's and the reply's a blank line apart, and is nothing when both are empty", () => {
        expect(joinThinking("From the server.", "From the reply.")).toBe("From the server.\n\nFrom the reply.");
        expect(joinThinking("", "Only inline.")).toBe("Only inline.");
        expect(joinThinking("", "")).toBeUndefined();
    });
});
