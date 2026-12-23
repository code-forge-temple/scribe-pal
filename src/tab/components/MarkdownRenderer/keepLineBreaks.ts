/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

type MarkdownNode = {type: string; value?: string; children?: MarkdownNode[]};

const withBreaks = (node: MarkdownNode): MarkdownNode[] => {
    if (node.type === "text" && node.value !== undefined) {
        return node.value.split("\n").flatMap((value, index): MarkdownNode[] => [...(index ? [{type: "break"}] : []), {type: "text", value}]);
    }

    if (node.children) node.children = node.children.flatMap(withBreaks);

    return [node];
};

/** A remark plugin. Markdown joins the lines of a paragraph or a list item; a model that breaks them means it. */
export const keepLineBreaks = () => (tree: MarkdownNode) => { withBreaks(tree); };
