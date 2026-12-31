/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {
    buildCommandBody,
    chatCommandsPrompt,
    commandFailureText,
    commandReplySystemPrompt,
    commandResultsMessage,
    commandsNotice,
    formatCommandResult,
    isEmptyCommandResult,
    normalizeAgenticSignalUrl,
    parseCommandMessage,
    parseCommandSuggestion,
    withSuggestionBlock
} from "./agenticSignal";
import {AttachedFile} from "./types";

const PNG_DATA_URL = "data:image/png;base64,iVBORw0KGgo=";

const attached = (name: string): AttachedFile => ({id: `id-${name}`, name, mimeType: "text/plain", size: 3, kind: "text"});

describe("the Agentic Signal address", () => {
    it("ends at /workflows/, whatever was pasted", () => {
        expect(normalizeAgenticSignalUrl("http://localhost:8001")).toBe("http://localhost:8001/workflows/");
        expect(normalizeAgenticSignalUrl(" http://192.168.1.5:8001/workflows ")).toBe("http://192.168.1.5:8001/workflows/");
        expect(normalizeAgenticSignalUrl("https://host/base/?x=1#y")).toBe("https://host/base/workflows/");
    });

    it("refuses what isn't an http(s) address", () => {
        expect(normalizeAgenticSignalUrl("ftp://host")).toBeNull();
        expect(normalizeAgenticSignalUrl("not a url")).toBeNull();
    });
});

describe("a command message", () => {
    it("is a /command at the start, in lower case, with the rest as its text", () => {
        expect(parseCommandMessage("  /Research solid-state batteries ")).toEqual({command: "research", text: "solid-state batteries"});
        expect(parseCommandMessage("/medical-analysis")).toEqual({command: "medical-analysis", text: ""});
    });

    it("isn't a path or a slash later in the text", () => {
        expect(parseCommandMessage("/etc/hosts")).toBeNull();
        expect(parseCommandMessage("what is 1/2?")).toBeNull();
    });
});

describe("a command's body", () => {
    it("sends the attached files by key and the captured image as a file, only when the text names them", () => {
        const body = buildCommandBody("check @attached-files and @captured-image", {capturedText: "", capturedImage: PNG_DATA_URL, attachedFiles: [attached("a.txt")]});

        expect(body.value.files).toEqual([
            {name: "a.txt", mimeType: "text/plain", fileId: "id-a.txt"},
            {name: "captured-image.png", base64: "iVBORw0KGgo=", mimeType: "image/png"},
        ]);
        expect(body.value.text).toBe("check and");
    });

    it("writes the captured text into the text, and sends nothing the text doesn't name", () => {
        const body = buildCommandBody("summarise @captured-text please", {capturedText: "Some page text.", capturedImage: PNG_DATA_URL, attachedFiles: [attached("a.txt")]});

        expect(body.value.text).toBe("summarise \n```text\nSome page text.\n```\n please");
        expect(body.value.files).toEqual([]);
    });
});

describe("what the chat says about commands", () => {
    it("says nothing about the / menu without Agentic Signal set up, and why it's empty otherwise", () => {
        expect(commandsNotice(undefined)).toBeUndefined();
        expect(commandsNotice({success: false, code: "not_configured", error: "x"})).toBeUndefined();
        expect(commandsNotice({success: false, code: "unauthorized", error: "Token refused."})).toBe("No commands available: Token refused.");
        expect(commandsNotice({success: true, commands: []})).toContain("no workflow is running for them");
        expect(commandsNotice({success: true, commands: [{command: "research", description: ""}]})).toBeUndefined();
    });

    it("names the node that failed and adds a hint for a closed app", () => {
        expect(commandFailureText("research", {code: "node_failed", error: "Timed out.", node: "LLM Process"})).toBe("/research failed at **LLM Process**: Timed out.");
        expect(commandFailureText("research", {code: "app_not_open", error: "Closed."})).toBe("/research failed: Closed. Open Agentic Signal, then try again.");
    });

    it("takes null, nothing and blank text for no result, and shows JSON results as a JSON block", () => {
        expect([null, undefined, "  "].every(isEmptyCommandResult)).toBe(true);
        expect(isEmptyCommandResult("ok")).toBe(false);
        expect(formatCommandResult({a: 1})).toBe("```json\n{\n    \"a\": 1\n}\n```");
    });

    it("cuts a result to half the context window, three characters a token, and says so", () => {
        const message = commandResultsMessage("research", "batteries", "x".repeat(100), 20);

        expect(message.startsWith("Results of /research for \"batteries\", from the Agentic Signal workflow you ran:")).toBe(true);
        expect(message).toContain(`${"x".repeat(30)}\n\n[… cut to fit the model's context window]`);
        expect(message).not.toContain("x".repeat(31));
    });

    it("asks for the sources only of a result that has links", () => {
        const run = {command: "stock", description: "Looks up prices.", request: "TSLA"};

        expect(commandReplySystemPrompt(run, "It rose [1].\n\n[1] https://example.com/tsla")).toContain("in Markdown, keeping any sources (with their URLs) the result cites.");
        expect(commandReplySystemPrompt(run, "It rose.")).toMatch(/in Markdown\. Say nothing/);
    });

    it("looks for links only in the result as the model reads it, not in its heading, which repeats the request", () => {
        const run = {command: "summarize", description: "", request: "https://example.com/bees"};
        const promptFor = (result: string, contextLimit = 8192) =>
            commandReplySystemPrompt(run, commandResultsMessage(run.command, run.request, result, contextLimit));

        expect(promptFor("Bees dance [1].\n\n[1] https://example.com/dance")).toContain("keeping any sources");
        expect(promptFor("The page couldn't be opened.")).not.toContain("sources");
        expect(promptFor(`${"x".repeat(100)} https://example.com/dance`, 20), "past the cut").not.toContain("sources");
    });

    it("closes a block that the cut leaves open", () => {
        expect(commandResultsMessage("drug", "", {name: "aspirin"}, 8)).toMatch(/```json\n\{"na\n```\n\n\[… cut to fit the model's context window\]$/);
        expect(commandResultsMessage("code", "", "Run:\n```bash\nnpm start\n```", 10)).toMatch(/```bash\nnp\n```\n\n\[… cut/);
    });

    it("gives the model a JSON result compact, so indentation doesn't take the result's room", () => {
        expect(commandResultsMessage("drug", "", {name: "aspirin", ids: [1, 2]}, 8192)).toContain("```json\n{\"name\":\"aspirin\",\"ids\":[1,2]}\n```");
    });
});

describe("command suggestions", () => {
    const commands = [{command: "medical-analysis", description: "Reads medical images and lab reports."}];

    it("tell the model the commands, and to pass files with @attached-files only to a command that reads them", () => {
        const prompt = chatCommandsPrompt(commands);

        expect(prompt).toContain("- /medical-analysis: Reads medical images and lab reports.");
        expect(prompt).toContain("write @attached-files in its input where you refer to them");
        expect(prompt).toContain("Never write it for any other command.");
        expect(prompt).toContain("```command\n/medical-analysis <the complete request, worded from the conversation>\n```");
    });

    it("are one /command line in a command block, naming a command on offer", () => {
        expect(parseCommandSuggestion("/medical-analysis what does @attached-files show?\n", "command", ["medical-analysis"]))
            .toEqual({command: "medical-analysis", text: "what does @attached-files show?", message: "/medical-analysis what does @attached-files show?"});
        expect(parseCommandSuggestion("/research x", "command", ["medical-analysis"])).toBeNull();
        expect(parseCommandSuggestion("/medical-analysis x", "bash", ["medical-analysis"])).toBeNull();
        expect(parseCommandSuggestion("/medical-analysis x\n/medical-analysis y", "command", ["medical-analysis"])).toBeNull();
    });

    it.each([
        ["after a blank line", "I have no live data.\n\n/earthquake any quakes near Tokyo?", "I have no live data.\n\n"],
        ["right under the text", "You can find out with:\n/earthquake any quakes near Tokyo?\n", "You can find out with:\n\n"],
        ["as the whole reply", "/earthquake any quakes near Tokyo?", ""],
        ["after another block", "```json\n{}\n```\n\n/earthquake any quakes near Tokyo?", "```json\n{}\n```\n\n"],
        ["after another block and the word command", "```json\n{}\n```\n\nCommand:\n/earthquake any quakes near Tokyo?", "```json\n{}\n```\n\nCommand:\n\n"],
    ])("get the block a model left out, %s", (_, reply, before) => {
        expect(withSuggestionBlock(reply, ["earthquake", "flight"])).toBe(`${before}\`\`\`command\n/earthquake any quakes near Tokyo?\n\`\`\``);
    });

    it.each([
        ["inline code", "`/earthquake any quakes near Tokyo?`"],
        ["the label of an empty block", "```earthquake any quakes near Tokyo?\n```"],
        ["the label of an empty block, with its slash", "``` /earthquake any quakes near Tokyo?\n\n```\n"],
        ["a block labelled with the command", "```earthquake\n/earthquake any quakes near Tokyo?\n```"],
        ["only their input, in a block labelled with the command", "```earthquake\nany quakes near Tokyo?\n```"],
    ])("get the command block when a model wrote them as %s", (_, suggestion) => {
        const block = "```command\n/earthquake any quakes near Tokyo?\n```";

        expect(withSuggestionBlock(`No live data.\n\n${suggestion}`, ["earthquake", "flight"])).toBe(`No live data.\n\n${block}`);
        expect(withSuggestionBlock(suggestion, ["earthquake", "flight"])).toBe(block);
    });

    it.each([
        ["one already in its block", "No data.\n\n```command\n/earthquake Tokyo\n```"],
        ["a second command, after one in its block", "No data.\n\n```command\n/earthquake Tokyo\n```\n\n/flight BA117"],
        ["a command with a placeholder", "To use it, type:\n\n/earthquake <place>"],
        ["a command that isn't on offer", "No data.\n\n/weather Tokyo"],
        ["a path", "Look in:\n/etc/hosts"],
        ["a command within a sentence", "Try /earthquake Tokyo"],
        ["a command that isn't last", "/earthquake Tokyo\n\nThat shows the quakes near Tokyo."],
        ["a list of commands", "You have:\n/flight BA117\n\n/earthquake Tokyo"],
        ["a line of a block cut short", "```bash\n/earthquake Tokyo"],
        ["a line of indented code", "For example:\n\n    /earthquake Tokyo"],
        ["a command as inline code within a sentence", "Try `/earthquake Tokyo`"],
        ["a list of commands as inline code", "You have:\n`/flight BA117`\n`/earthquake Tokyo`"],
        ["a list of commands in blocks labelled with them", "You have:\n\n```flight\n/flight BA117\n```\n\n```earthquake\n/earthquake Tokyo\n```"],
        ["a list of inputs in blocks labelled with their commands", "You have:\n\n```flight\nBA117\n```\n\n```earthquake\nTokyo\n```"],
        ["a list of commands as labels", "You have:\n\n```flight BA117\n```\n\n```earthquake Tokyo\n```"],
        ["inline code that isn't a command on offer", "Look in:\n`/etc`"],
        ["a placeholder in a block labelled with its command", "Type:\n\n```earthquake\n/earthquake <place>\n```"],
        ["a placeholder alone in a block labelled with its command", "Type:\n\n```earthquake\n<place>\n```"],
        ["a command in a block of another language", "Type:\n\n```bash\n/earthquake Tokyo\n```"],
        ["a block of another language", "Type:\n\n```bash\nls\n```"],
        ["another command in a block labelled with one", "Type:\n\n```flight\n/earthquake Tokyo\n```"],
        ["a text under a label that has its input already", "The result:\n\n```flight BA117\nLate.\n```"],
        ["a card copied from a command's result", "The result:\n\n```earthquake\n{\"card\": \"earthquake\", \"data\": {}}\n```"],
        ["a block labelled with a command, of several lines", "Both:\n\n```earthquake\n/earthquake Tokyo\n/earthquake Osaka\n```"],
        ["an empty block", "Nothing:\n\n```\n```"],
    ])("leave %s as it is", (_, reply) => {
        expect(withSuggestionBlock(reply, ["earthquake", "flight"])).toBe(reply);
    });
});
