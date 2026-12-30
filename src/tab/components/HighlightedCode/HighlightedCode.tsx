/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {CSSProperties, ReactNode} from "react";
import SyntaxHighlighter from "react-syntax-highlighter/dist/esm/prism-light";
import {createStyleObject} from "react-syntax-highlighter/dist/esm/create-element";
import oneDark from "react-syntax-highlighter/dist/esm/styles/prism/one-dark";
import {prepareLanguage} from "./languages";

type HighlightedCodeProps = {
    code: string;
    language: string;
    /** For the block around the code. */
    style?: CSSProperties;
};

const stylesByClass = new Map<string, CSSProperties>();

const styleFor = (classNames: string[]) => {
    const key = classNames.join(" ");
    const style = stylesByClass.get(key) ?? createStyleObject(classNames, {}, oneDark);

    stylesByClass.set(key, style);

    return style;
};

const draw = ({value, properties, children}: rendererNode, key: number): ReactNode => (
    children ? <span key={key} style={styleFor(properties?.className ?? [])}>{children.map(draw)}</span> : value
);

// The library's own drawing compares every token with every selector of the theme: 25 KB of code froze the page for 2 s.
const drawRows = ({rows}: rendererProps) => rows.map(draw);

export const HighlightedCode = ({code, language, style}: HighlightedCodeProps) => {
    prepareLanguage(language);

    return (
        // `wrapLines` off, or a renderer of one's own turns it on. The overscroll: the wheel over code still scrolls the chat.
        <SyntaxHighlighter
            style={oneDark}
            language={language}
            customStyle={{display: "block", overscrollBehavior: "contain auto", ...style}}
            wrapLines={false}
            renderer={drawRows}
        >
            {code}
        </SyntaxHighlighter>
    );
};
