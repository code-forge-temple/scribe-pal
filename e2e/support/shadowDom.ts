/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

// Each read of the document renumbers nodeId; backendNodeId stays the element's for as long as it exists.
export interface DomNode {
    backendNodeId: number;
    nodeName: string;
    attributes?: string[];
    children?: DomNode[];
    shadowRoots?: DomNode[];
}

export type NodeTest = (node: DomNode) => boolean;

export const findAll = (node: DomNode, test: NodeTest, found: DomNode[] = []): DomNode[] => {
    if (test(node)) found.push(node);

    for (const child of node.children ?? []) findAll(child, test, found);

    for (const root of node.shadowRoots ?? []) findAll(root, test, found);

    return found;
};

export const attr = (node: DomNode | undefined, name: string): string | undefined => {
    const attributes = node?.attributes ?? [];
    const index = attributes.indexOf(name);

    return index >= 0 ? attributes[index + 1] : undefined;
};

export const byClass = (className: string): NodeTest => (node) => (attr(node, "class") ?? "").split(/\s+/).includes(className);

export const byTag = (tagName: string): NodeTest => (node) => node.nodeName === tagName.toUpperCase();

export const and = (...tests: NodeTest[]): NodeTest => (node) => tests.every((test) => test(node));
