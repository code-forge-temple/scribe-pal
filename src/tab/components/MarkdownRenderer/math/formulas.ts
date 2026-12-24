/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

export type Formula = {tex: string; isDisplay: boolean; source: string};

type MarkdownNode = {
    type: string;
    value?: string;
    url?: string;
    children?: MarkdownNode[];
    data?: {hName: string; hProperties: Formula};
};

// Private characters, which Markdown takes for a word like any other.
const OPEN = "\uE000";
const CLOSE = "\uE001";
const MARKERS = new RegExp(`${OPEN}(\\d+)${CLOSE}`, "g");

// Not over an empty line: a formula is in one paragraph. Nor longer than any is, or each unclosed sign would have the rest searched.
const INSIDE = "(?:(?!\\n[ \\t]*\\n)[\\s\\S]){1,1500}?";

const TOKENS = new RegExp([
    // Code comes first, so nothing in it is a formula: a fenced block, to its end or the text's, then code in a line.
    "(?<=^|\\n)[ \\t>]*(?<fence>`{3,}|~{3,})[^\\n]*(?:\\n(?![ \\t>]*\\k<fence>)[^\\n]*)*(?:\\n[^\\n]*)?",
    "(?<!`)(?<ticks>`+)(?!`)[\\s\\S]*?(?<!`)\\k<ticks>(?!`)",
    "\\\\\\$",
    `\\$\\$(?<dollars>${INSIDE})\\$\\$(?!\\d)`,
    `\\\\\\[(?<brackets>${INSIDE})\\\\\\]`,
    `\\\\\\((?<parens>${INSIDE})\\\\\\)`,
    // Pandoc's rule, a little stricter, keeps out "$5 to $10", "US$5" and "$HOME/$USER": text right inside both signs, none right outside.
    `(?<![\\w$\\\\])\\$(?![\\s$])(?<single>(?:(?!\\n[ \\t]*\\n)[^$])+?)(?<!\\s)\\$(?![\\w$])`,
].join("|"), "g");

/** The text with a marker in place of each formula, so that Markdown doesn't read "_", "*", "|" or "\" in it. */
export const markFormulas = (text: string): {marked: string; formulas: Formula[]} => {
    const formulas: Formula[] = [];

    const marked = text.replaceAll(TOKENS, (source: string, ...rest: unknown[]) => {
        const {dollars, brackets, parens, single} = rest.at(-1) as Record<string, string | undefined>;
        const tex = dollars ?? brackets ?? parens ?? single;

        if (tex === undefined || tex.trim() === "") return source;

        formulas.push({tex, isDisplay: dollars !== undefined || brackets !== undefined, source});

        return `${OPEN}${formulas.length - 1}${CLOSE}`;
    });

    return {marked, formulas};
};

const isDisplayed = (node?: MarkdownNode) => node?.data?.hProperties.isDisplay === true;

const withFormulas = (node: MarkdownNode, formulas: Formula[]): MarkdownNode[] => {
    const restored = (text: string) => text.replace(MARKERS, (_, index: string) => formulas[Number(index)].source);

    if (node.type === "text" && node.value !== undefined) {
        // Split at a pattern with a group, every second part is what the group caught.
        return node.value.split(MARKERS).flatMap((part, index): MarkdownNode[] => {
            if (index % 2 === 0) return part ? [{type: "text", value: part}] : [];

            const {tex, isDisplay, source} = formulas[Number(part)];

            return [{type: "formula", data: {hName: "tex-formula", hProperties: {tex, isDisplay, source}}}];
        });
    }

    // An indented code block or an address: not a formula's place after all.
    if (node.value !== undefined) node.value = restored(node.value);

    if (node.url !== undefined) node.url = restored(node.url);

    if (node.children) {
        node.children = node.children
            .flatMap((child) => withFormulas(child, formulas))
            // A displayed formula is on lines of its own already.
            .filter(({type}, index, all) => type !== "break" || !(isDisplayed(all[index - 1]) || isDisplayed(all[index + 1])));
    }

    return [node];
};

/** A remark plugin: the formulas in place of their markers. */
export const placeFormulas = (formulas: Formula[]) => (tree: MarkdownNode) => { withFormulas(tree, formulas); };
