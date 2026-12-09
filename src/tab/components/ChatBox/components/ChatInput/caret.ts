/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {RefObject, useLayoutEffect} from "react";

/** The width of `text` in the input's font; undefined where the browser can't measure it. */
export const textWidth = (input: HTMLElement, text: string): number | undefined => {
    const context = document.createElement("canvas").getContext("2d");

    if (!context) return undefined;

    context.font = window.getComputedStyle(input).font;

    return context.measureText(text).width;
};

/** Where the caret is on the page, for the menu to open under it. */
export const caretPoint = (input: HTMLElement & {scrollLeft: number}, textUpToCaret: string) => {
    const width = textWidth(input, textUpToCaret);

    if (width === undefined) return undefined;

    const style = window.getComputedStyle(input);
    const textStart = parseFloat(style.borderLeftWidth || "0") + parseFloat(style.paddingLeft || "0");
    const {top, left} = input.getBoundingClientRect();

    return {top, left: left + textStart + width - input.scrollLeft};
};

/** Puts the selection at the caret and scrolls the input so the caret stays in sight. */
export const useCaretInView = (inputRef: RefObject<HTMLTextAreaElement | null>, message: string, caret: number) => {
    useLayoutEffect(() => {
        const input = inputRef.current;

        if (!input) return;

        input.setSelectionRange(caret, caret);

        const caretLeft = textWidth(input, message.slice(0, caret));

        if (caretLeft !== undefined && caretLeft > input.scrollLeft + input.clientWidth) {
            input.scrollLeft = caretLeft - input.clientWidth + (textWidth(input, "M") ?? 0);
        }
    }, [inputRef, message, caret]);
};
