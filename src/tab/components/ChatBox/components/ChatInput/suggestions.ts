/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {SUGGESTIONS} from '../../../../utils/constants';
import {Suggestion} from './components/ChatInputSuggestions';

const KEYWORD_SUGGESTIONS: Suggestion[] = SUGGESTIONS.map((value) => ({value}));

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
export const menuContent = (message: string, caret: number, commands: Suggestion[], commandsNotice?: string): MenuContent | null => {
    const words = message.slice(0, caret).split(/\s/);
    const lastWord = words.pop() || "";
    const isCommandWord = lastWord.startsWith("/") && words.every((word) => word === "");
    const options = lastWord.startsWith("@") ? KEYWORD_SUGGESTIONS : isCommandWord ? commands : [];
    const suggestions = matchingSuggestions(options, lastWord);
    const notice = isCommandWord && !commands.length ? commandsNotice : undefined;

    return suggestions.length || notice ? {suggestions, notice} : null;
};
