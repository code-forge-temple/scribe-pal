/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {Reference} from '../../../../utils/references';
import {Suggestion} from './components/ChatInputSuggestions';

export type MenuItems = {references: Reference[]; commands: Suggestion[]; commandsNotice?: string};

export type MenuContent = {suggestions: Suggestion[]; notice?: string};

// Those starting with the typed word first, then, from two letters after the `/` or `@` on
// (one would match nearly everything), those containing them.
export const matchingSuggestions = (options: Suggestion[], typed: string): Suggestion[] => {
    const query = typed.toLowerCase();
    const starting = options.filter((option) => option.value.toLowerCase().startsWith(query));
    const containing = query.length > 2
        ? options.filter((option) => !starting.includes(option) && option.value.toLowerCase().includes(query.slice(1)))
        : [];

    return [...starting, ...containing];
};

/**
 * What the menu offers for the word before the caret: the references after `@`, the commands after a `/` that starts the
 * message (or why there are none); null for no menu.
 */
export const menuContent = (message: string, caret: number, {references, commands, commandsNotice}: MenuItems): MenuContent | null => {
    const words = message.slice(0, caret).split(/\s/);
    const lastWord = words.pop() || "";
    const isCommandWord = lastWord.startsWith("/") && words.every((word) => word === "");
    const options = lastWord.startsWith("@") ? references.map((value) => ({value})) : isCommandWord ? commands : [];
    const suggestions = matchingSuggestions(options, lastWord);
    const notice = isCommandWord && !commands.length ? commandsNotice : undefined;

    return suggestions.length || notice ? {suggestions, notice} : null;
};
