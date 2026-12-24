/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import SyntaxHighlighter from "react-syntax-highlighter/dist/esm/prism-light";
import * as languages from "react-syntax-highlighter/dist/esm/languages/prism";

type Language = {(prism: unknown): void; displayName: string; aliases?: string[]};

const languageByName = new Map((Object.values(languages) as Language[]).flatMap((language) => (
    [language.displayName, ...(language.aliases ?? [])].map((name): [string, Language] => [name, language])
)));

const prepared = new Set<Language>();

/**
 * Builds a language's rules, before code in it is highlighted; nothing for one that isn't known. The library builds those of all
 * 297 as it loads, half a second on every page that shows a chat.
 */
export const prepareLanguage = (name: string) => {
    const language = languageByName.get(name);

    // The library forgets that it has the extras below, which can't be added twice.
    if (!language || prepared.has(language)) return;

    prepared.add(language);
    SyntaxHighlighter.registerLanguage(language.displayName, language);
};

// These add to one another, so they come first and in the library's own order: JavaScript inside HTML, what TypeScript takes from it…
["markup", "css", "clike", "regex", "javascript", "css-extras", "js-templates", "jsdoc", "js-extras"].forEach(prepareLanguage);
