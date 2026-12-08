/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

// Models whose Ollama template doesn't declare thinking write it into the reply between their own markers.
const INLINE_THINKING_FORMATS: {open: string; close: string; label?: RegExp}[] = [
    // MedGemma 1.5 (4B): "<unused94> thought …<unused95>answer". The label is a lowercase "thought" before a space, a line
    // break or the closing marker, so an answer after the marker alone ("Thought patterns…", "thought-provoking…") isn't.
    {open: "<unused94>", close: "<unused95>", label: /^\s*thought(?=\s|<unused95>|$)/},
    // DeepSeek-R1-style models.
    {open: "<think>", close: "</think>"},
];

// Only reasoning that opens the reply: a reply merely mentioning a marker stays as it is. Run on the whole
// reply so far, since a marker can arrive split across chunks; until `final`, a possible marker's start is held back.
export function splitInlineThinking (raw: string, final: boolean): {thinking: string; reply: string} {
    const text = raw.trimStart();

    for (const {open, close, label} of INLINE_THINKING_FORMATS) {
        if (!final && text.length < open.length && open.startsWith(text)) return {thinking: "", reply: ""};

        if (!text.startsWith(open)) continue;

        const afterOpen = text.slice(open.length);
        const body = label ? afterOpen.replace(label, "") : afterOpen;
        const bareMarker = label !== undefined && !label.test(afterOpen);
        const end = body.indexOf(close);

        // A complete reply whose closing marker never came: MedGemma's marker alone, with no label after it, opens some
        // of its answers, so that's all reply. Anything else (a <think> block, MedGemma's labelled thought) is thinking
        // cut short, by the token limit say, and stays thinking.
        if (end === -1) return final && bareMarker ? {thinking: "", reply: body.trim()} : {thinking: body.trim(), reply: ""};

        return {thinking: body.slice(0, end).trim(), reply: body.slice(end + close.length).trimStart()};
    }

    return {thinking: "", reply: raw};
}

// The server's thinking and the thinking written into the reply, a blank line apart, so one's last sentence doesn't
// run into the other's first.
export function joinThinking (fromServer: string, inline: string): string | undefined {
    return [fromServer, inline].filter(Boolean).join("\n\n") || undefined;
}
