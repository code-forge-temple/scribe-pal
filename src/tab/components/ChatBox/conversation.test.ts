/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {AttachedFile} from "../../utils/types";
import {formatMessage, stamped, systemMessage, toConversation} from "./conversation";

const FILE: AttachedFile = {id: "f1", name: "notes.md", mimeType: "text/markdown", size: 10, kind: "text"};

const RESEARCH = {name: "research", description: "", body: {type: "markdown-and-files" as const, value: {text: "batteries", files: []}}};

const STAMP = /^\[\w{3} \d{1,2} \w{3} \d{4}, \d{2}:\d{2} GMT[^\]]*\]\n/;

describe("what the model is sent", () => {
    it("puts the captured text and image in place of their tags, and drops a tag with nothing captured", () => {
        expect(formatMessage("explain @captured-text", {capturedText: "a paragraph", capturedImage: ""})).toBe("explain \n```text\na paragraph\n```\n");
        expect(formatMessage("what is in @captured-image?", {capturedText: "", capturedImage: "data:image/png;base64,AA"}))
            .toBe("what is in \n![Captured Image](data:image/png;base64,AA)\n?");
        expect(formatMessage("explain @captured-text", {capturedText: "", capturedImage: ""})).toBe("explain ");
    });

    it("puts the captured text in as it is, whatever it contains, at each of its tags", () => {
        const capturedText = "$$e^{i\\pi}=-1$$ and grep '^a$' costs $5 & $&";

        expect(formatMessage("explain @captured-text", {capturedText, capturedImage: ""})).toBe(`explain \n\`\`\`text\n${capturedText}\n\`\`\`\n`);
        expect(formatMessage("@captured-text, again: @captured-text", {capturedText: "X", capturedImage: ""}))
            .toBe("\n```text\nX\n```\n, again: \n```text\nX\n```\n");
    });

    it("joins the system prompt's parts with blank lines, leaving empty ones out, and sends none when all are empty", () => {
        expect(systemMessage(" Answer briefly. ", "", "## Commands")).toEqual([{role: "system", content: "Answer briefly.\n\n## Commands"}]);
        expect(systemMessage("", "  ")).toEqual([]);
    });

    it("stamps a message on a line of its own, when it has a time", () => {
        expect(stamped("hello", Date.UTC(2026, 11, 9, 14, 3))).toMatch(new RegExp(`${STAMP.source}hello$`));
        expect(stamped("hello")).toBe("hello");
    });

    it("builds the conversation: no replies in progress or switch lines, a command's results before its reply, files on plain messages only", () => {
        const conversation = toConversation([
            {sender: "user", text: "read this", attachments: [FILE]},
            {sender: "ScribePal", text: "ScribePal: done"},
            {sender: "user", text: "/research batteries", attachments: [FILE], command: RESEARCH},
            {sender: "ScribePal", text: "ScribePal: the results say…", commandResults: {label: "Results of /research", content: "RESULTS"}},
            {sender: "ScribePal", text: "", modelSwitch: {model: "b", previousModel: "a"}},
            {sender: "ScribePal", text: "…", loading: true},
        ]);

        expect(conversation).toEqual([
            {role: "user", content: "read this", files: [FILE]},
            {role: "assistant", content: "ScribePal: done"},
            {role: "user", content: "/research batteries"},
            {role: "user", content: "RESULTS"},
            {role: "assistant", content: "ScribePal: the results say…"},
        ]);
    });
});
