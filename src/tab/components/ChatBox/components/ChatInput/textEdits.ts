/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

// The chat box edits its text itself, so the page never sees the keys typed into it.

export type Edit = {message: string; caret: number};

type KeyEdit = (message: string, start: number, end: number) => Edit;

const replaced = (message: string, start: number, end: number, text: string): Edit => ({
    message: message.slice(0, start) + text + message.slice(end),
    caret: start + text.length,
});

export const deletedBackward: KeyEdit = (message, start, end) => {
    if (start !== end) return replaced(message, start, end, "");

    return start > 0 ? replaced(message, start - 1, start, "") : {message, caret: start};
};

export const deletedForward: KeyEdit = (message, start, end) => replaced(message, start, start === end ? start + 1 : end, "");

// One line: the input is a single row.
export const pasted = (message: string, start: number, end: number, text: string): Edit => replaced(message, start, end, text.replace(/\r\n|\n|\t/g, " "));

const KEY_EDITS = new Map<string, KeyEdit>([["Backspace", deletedBackward], ["Delete", deletedForward]]);

/** The edit a key makes; undefined for a key that edits nothing. */
export const keyEdit = (key: string, message: string, start: number, end: number): Edit | undefined => {
    const edit = KEY_EDITS.get(key);

    if (edit) return edit(message, start, end);

    return key.length === 1 ? replaced(message, start, end, key) : undefined;
};

const BROWSER_KEYS = new Set(["Home", "End"]);

/** Caret moves and shortcuts, which the browser handles. */
export const isBrowserKey = ({key, ctrlKey, metaKey}: {key: string; ctrlKey: boolean; metaKey: boolean}) =>
    ctrlKey || metaKey || key.startsWith("Arrow") || BROWSER_KEYS.has(key);

/** The word before the caret replaced by a chosen suggestion, with a space after it. */
export const withSuggestion = (message: string, caret: number, option: string): Edit => {
    const words = message.slice(0, caret).split(" ");

    words[words.length - 1] = option;

    const upToCaret = words.join(" ");

    return {message: `${upToCaret} ${message.slice(caret)}`, caret: upToCaret.length + 1};
};
