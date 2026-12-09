/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {isBrowserKey, keyEdit, pasted, withSuggestion} from "./textEdits";

const key = (name: string, modifiers: {ctrlKey?: boolean; metaKey?: boolean} = {}) => ({key: name, ctrlKey: false, metaKey: false, ...modifiers});

describe("the chat input's own text editing", () => {
    it("types a character at the caret or over the selection, the caret after it", () => {
        expect(keyEdit("l", "helo", 3, 3)).toEqual({message: "hello", caret: 4});
        expect(keyEdit("X", "hello", 1, 4)).toEqual({message: "hXo", caret: 2});
    });

    it("deletes backward and forward, a selection either way", () => {
        expect(keyEdit("Backspace", "hello", 5, 5)).toEqual({message: "hell", caret: 4});
        expect(keyEdit("Backspace", "hello", 0, 0)).toEqual({message: "hello", caret: 0});
        expect(keyEdit("Delete", "hello", 0, 0)).toEqual({message: "ello", caret: 0});
        expect(keyEdit("Backspace", "hello", 1, 3)).toEqual({message: "hlo", caret: 1});
        expect(keyEdit("Delete", "hello", 1, 3)).toEqual({message: "hlo", caret: 1});
    });

    it("leaves keys that type nothing alone, a key named like an object's method too", () => {
        expect(keyEdit("Tab", "hi", 2, 2)).toBeUndefined();
        expect(keyEdit("toString", "hi", 2, 2)).toBeUndefined();
    });

    it("pastes on one line", () => {
        expect(pasted("ab", 1, 1, "x\r\ny\nz\tw")).toEqual({message: "ax y z wb", caret: 8});
    });

    it("leaves caret moves and shortcuts to the browser", () => {
        expect([key("ArrowLeft"), key("Home"), key("End"), key("a", {ctrlKey: true}), key("v", {metaKey: true})].every(isBrowserKey)).toBe(true);
        expect([key("a"), key("Enter"), key("Backspace")].some(isBrowserKey)).toBe(false);
    });

    it("puts a chosen suggestion in place of the word before the caret, with a space after it", () => {
        expect(withSuggestion("look at @att now", 12, "@attached-files")).toEqual({message: "look at @attached-files  now", caret: 24});
        expect(withSuggestion("/res", 4, "/research")).toEqual({message: "/research ", caret: 10});
    });
});
