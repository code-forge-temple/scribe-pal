/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {EXTENSION_NAME} from "../../common/constants";
import {ATTACHED_TAG, CAPTURED_IMAGE_TAG, CAPTURED_TAG} from "./constants";
import {AttachedFile, ChatCommandBody, CommandFile, CommandRun} from "./types";
import {AgenticSignalCommand, FetchCommandsResponse} from "../services/agenticSignalService/types";

export const AGENTIC_SIGNAL_URL_STORAGE_KEY = "agenticSignalUrl";

export const AGENTIC_SIGNAL_TOKEN_STORAGE_KEY = "agenticSignalToken";

export const TOKEN_NOT_RECOGNIZED = "Add a connection in Agentic Signal's Settings → Workflows → Outside connections, and paste its token into ScribePal's popup.";

// Nothing here counts tokens, so a result is cut by characters.
const RESULTS_SHARE_OF_CONTEXT = 0.5;
const CHARS_PER_TOKEN = 3;

export const normalizeAgenticSignalUrl = (url: string): string | null => {
    let parsed: URL;

    try {
        parsed = new URL(url.trim());
    } catch {
        return null;
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;

    const path = parsed.pathname.replace(/\/+$/, "");

    parsed.pathname = path.endsWith("/workflows") ? `${path}/` : `${path}/workflows/`;
    parsed.search = "";
    parsed.hash = "";

    return parsed.href;
};

// Null for a path like "/etc/hosts": that's an ordinary message.
export const parseCommandMessage = (message: string): {command: string; text: string} | null => {
    const match = /^\s*\/([a-z0-9][a-z0-9-]*)(?:\s+([\s\S]*))?$/i.exec(message);

    return match ? {command: match[1].toLowerCase(), text: (match[2] ?? "").trim()} : null;
};

const imageFile = (dataUrl: string): CommandFile | null => {
    const match = /^data:([\w.+-]+\/[\w.+-]+)?[^,]*;base64,([\s\S]*)$/.exec(dataUrl);

    if (!match) return null;

    const mimeType = match[1] || "image/png";
    const extension = mimeType.split("/")[1].replace(/\+.*$/, "").replace("jpeg", "jpg");

    return {name: `captured-image.${extension}`, base64: match[2], mimeType};
};

export const buildCommandBody = (
    text: string,
    {capturedText, capturedImage, attachedFiles}: {capturedText: string, capturedImage: string, attachedFiles: AttachedFile[]}
): ChatCommandBody => {
    const files: ChatCommandBody["value"]["files"] = [];

    if (text.includes(ATTACHED_TAG)) {
        files.push(...attachedFiles.map(({name, mimeType, id}) => ({name, mimeType, fileId: id})));
    }

    const image = text.includes(CAPTURED_IMAGE_TAG) && capturedImage ? imageFile(capturedImage) : null;

    if (image) {
        files.push(image);
    }

    // Tags out before the captured text goes in, so its own text is never touched.
    const [beforeCaptured, ...afterCaptured] = [ATTACHED_TAG, CAPTURED_IMAGE_TAG]
        .reduce((current, tag) => current.split(tag).join(""), text)
        .replace(/ {2,}/g, " ")
        .split(CAPTURED_TAG);
    const inlined = afterCaptured.length
        ? beforeCaptured + (capturedText ? "\n```text\n" + capturedText + "\n```\n" : "") + afterCaptured.join("")
        : beforeCaptured;

    return {type: "markdown-and-files", value: {text: inlined.trim(), files}};
};

// What the `/` menu says when it has no commands to offer; nothing without Agentic Signal set up, so `/` stays out of the way.
export const COMMANDS_CHECKING = "Checking Agentic Signal for commands…";

export const commandsNotice = (response?: FetchCommandsResponse): string | undefined => {
    if (!response || (response.success === false && response.code === "not_configured")) return undefined;

    if (!response.success) return `No commands available: ${response.error}`;

    return response.commands.length
        ? undefined
        : "No commands available: no workflow is running for them in Agentic Signal. Open one that starts with a Workflow Input and switch it to Run.";
};

export const commandRunningText = (command: string) => `Running **/${command}** on Agentic Signal…`;

export const commandUnavailableText = (command: string, reason?: string) => `/${command} isn't available from Agentic Signal right now. ${
    reason ?? `To offer it, open a workflow for /${command} in one of your layers and switch its Workflow Input to Run.`
}`;

const FAILURE_HINTS: Record<string, (command: string) => string> = {
    app_not_open: () => "Open Agentic Signal, then try again.",
    no_listener: (command) => `Open a workflow for /${command} in one of your layers and switch its Workflow Input to Run.`,
};

export const commandFailureText = (command: string, {code, error, node}: {code: string; error: string; node?: string}) => {
    const hint = FAILURE_HINTS[code]?.(command);

    return `/${command} failed${node ? ` at **${node}**` : ""}: ${error}${hint ? ` ${hint}` : ""}`;
};

export const commandInterruptedText = (command: string) => `/${command} was interrupted before Agentic Signal answered.`
    + " Re-send the message to run it again.";

export const commandLostText = (command: string) => `/${command} is no longer known to Agentic Signal: it finished over 10 minutes ago,`
    + " or was cancelled after 2 minutes without anyone checking on it. Re-send the message to run it again.";

export const isEmptyCommandResult = (result: unknown) => result === null || result === undefined || (typeof result === "string" && !result.trim());

export const formatCommandResult = (result: unknown): string => typeof result === "string"
    ? result
    : "```json\n" + JSON.stringify(result, null, 4) + "\n```";

// Compact: a cut counts characters, and indentation would take the result's room.
export const jsonBlock = (value: unknown) => "```json\n" + JSON.stringify(value) + "\n```";

const hasOpenBlock = (text: string) => (text.match(/```/g) ?? []).length % 2 === 1;

export const commandResultsLabel = (command: string) => `Results of /${command}`;

const resultsHeading = (command: string, request: string) =>
    `Results of /${command}${request ? ` for "${request}"` : ""}, from the Agentic Signal workflow you ran:\n\n`;

export const commandResultsMessage = (command: string, request: string, result: unknown, contextLimit: number): string => {
    const whole = typeof result === "string" ? result : jsonBlock(result);
    const kept = whole.slice(0, Math.floor(contextLimit * RESULTS_SHARE_OF_CONTEXT * CHARS_PER_TOKEN));
    const body = kept === whole ? whole : `${kept}${hasOpenBlock(kept) ? "\n```" : ""}\n\n[… cut to fit the model's context window]`;

    return resultsHeading(command, request) + body;
};

// It names the request: with an earlier question in the chat, some models (gpt-oss) answered that one instead.
export const commandReplySystemPrompt = ({command, description, request}: CommandRun, resultsMessage: string): string => {
    const what = description ? ` (${description.replace(/\.$/, "")})` : "";
    const asked = [`/${command}`, request].filter(Boolean).join(" ");
    // The heading repeats the request, whose links aren't sources. Taken off here: after a reload, only the whole message is left.
    const result = resultsMessage.replace(resultsHeading(command, request), "");
    // Asked to keep them when there are none, llama3.2:3b and gemma3:4b made up links in 13 of 16 replies.
    const sources = /https?:\/\//.test(result) ? ", keeping any sources (with their URLs) the result cites" : "";

    return `You are ${EXTENSION_NAME}. You ran the workflow /${command}${what} for the user's request "${asked}", and its result is in the last message.`
        + ` Answer that request from it: clear and well structured, in Markdown${sources}.`
        + " Say nothing the result doesn't support.";
};

const COMMAND_SUGGESTION_LANGUAGE = "command";

export const chatCommandsPrompt = (commands: AgenticSignalCommand[]): string => {
    const list = commands.map(({command, description}) => `- /${command}${description ? `: ${description}` : ""}`).join("\n");
    const fence = "```";

    /* eslint-disable max-len */
    return `---

## Commands you can suggest

The user has commands: Agentic Signal workflows that look things up and come back with fresh results. You can't run them, but you can suggest one at the end of a reply: the user sees it with a Run button, and running it is like typing it.

The commands:
${list}

- Suggest one when the user asks for something the conversation can't fully answer: a new angle or aspect of a topic, a comparison with something earlier results didn't cover, a different place, or more recent information. Answer first from what you have, saying what it doesn't cover, then suggest the command that would find out. Don't stretch earlier results to a question they weren't about, and don't present your own memory as if it had been looked up.
- Don't suggest one when the question is about the conversation itself: summarising, explaining or rewording earlier answers or results, or the text, files and images the user shared, unless a command reads such files (below).
- The user's messages may come with files: sections after their text headed ### File name "…" or ### Image N (file name "…") attached. To pass those files to a command whose description says it reads files (images, documents…), write ${ATTACHED_TAG} in its input where you refer to them, for example: what does ${ATTACHED_TAG} show? Never write it for any other command.
- Suggest at most one, as the very last thing in the reply, in exactly this form: the command and its input on one line, the input a complete request worded from the conversation (the topic together with the angle asked about).

${fence}${COMMAND_SUGGESTION_LANGUAGE}
/${commands[0]?.command ?? "command"} <the complete request, worded from the conversation>
${fence}`;
    /* eslint-enable max-len */
};

export const parseCommandSuggestion = (
    code: string,
    language: string | undefined,
    commands: string[]
): {command: string; text: string; message: string} | null => {
    const message = code.trim();

    if (language?.toLowerCase() !== COMMAND_SUGGESTION_LANGUAGE || message.includes("\n")) return null;

    const parsed = parseCommandMessage(message);

    return parsed && commands.includes(parsed.command) ? {...parsed, message} : null;
};

// Spaces and tabs only: with line breaks, the end of any block before a line starting with "Command" would match.
const COMMAND_BLOCK = /(?:```|~~~)[ \t]*command\b/i;

// "/weather <city>" shows how to use a command.
const PLACEHOLDER = /<\w[^<>]*>/;

const withoutCodeMarks = (line: string) => line.replace(/^`([^`]+)`$/, "$1");

// A block of one line at most, at the reply's end: its label and that line.
const LAST_BLOCK = /(?:^|\n)```([^\n`]*)\n(?:([^\n`]*)\n)?```$/;

/**
 * The command a block labelled with it suggests: "compound hydrazine" on an empty block, or "compound" on one holding
 * /compound hydrazine or only hydrazine. JSON isn't an input: a model may copy a card from a command's result.
 */
const commandOfBlock = (label: string, line: string): string => {
    const command = label.trim().replace(/^\//, "");

    if (!line) return `/${command}`;

    if (line.startsWith("/")) return parseCommandMessage(line)?.command === command.toLowerCase() ? line : "";

    const isInput = !/\s/.test(command) && !/^[{[]/.test(line);

    return isInput ? `/${command} ${line}` : "";
};

const splitSuggestion = (reply: string): {before: string; suggested: string} => {
    const text = reply.trimEnd();
    const block = LAST_BLOCK.exec(text);

    if (block) return {before: text.slice(0, block.index).trimEnd(), suggested: commandOfBlock(block[1], (block[2] ?? "").trim())};

    const lines = text.split("\n");
    const last = lines.pop() ?? "";

    return {before: lines.join("\n").trimEnd(), suggested: withoutCodeMarks(last)};
};

/**
 * A finished reply that ends with a suggested command, with the command block the model left out around it, or wrote in
 * another way: as inline code, or with the command as the block's label. Small models often do, larger ones now and then,
 * and after that in every reply: they copy their own.
 */
export const withSuggestionBlock = (reply: string, commands: string[]): string => {
    const {before, suggested} = splitSuggestion(reply);
    const isCommand = (line: string) => line.startsWith("/") && commands.includes(parseCommandMessage(line)?.command ?? "");
    const isListOfCommands = isCommand(splitSuggestion(before).suggested);
    const isSuggestion = isCommand(suggested) && !PLACEHOLDER.test(suggested) && !isListOfCommands;

    if (!isSuggestion || COMMAND_BLOCK.test(before) || hasOpenBlock(before)) return reply;

    return [before, `\`\`\`${COMMAND_SUGGESTION_LANGUAGE}\n${suggested}\n\`\`\``].filter(Boolean).join("\n\n");
};
