/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useState, useCallback, useMemo, FC, ReactNode, createContext, useContext} from "react";
import ReactMarkdown, {Components, ExtraProps} from "react-markdown";
import remarkGfm from "remark-gfm";
import {findPlace} from "./findPlace";
import {keepLineBreaks} from "./keepLineBreaks";
import {Formula} from "./math/Formula";
import {markFormulas, placeFormulas} from "./math/formulas";
import styles from "./MarkdownRenderer.scss?inline";
import {withShadowStyles} from "../../utils/withShadowStyles";
import {HighlightedCode} from "../HighlightedCode";

// Draws a fenced block given its text and language, or returns undefined to leave it code.
export type CodeBlockRenderer = (code: string, language: string) => ReactNode | undefined;

interface MarkdownRendererProps {
    content: string;
    codeBlockRenderer?: CodeBlockRenderer;
    /** A file's lines are often wrapped at a width; a model's are meant. */
    joinsLines?: boolean;
}

// Through context, not `components`: a new entry there is a new component type, which remounts every block.
const CodeBlockRendererContext = createContext<CodeBlockRenderer | undefined>(undefined);

type CodeBlockProps = React.ComponentPropsWithoutRef<"code"> & ExtraProps & {inline?: boolean};

const CodeBlock: FC<CodeBlockProps> = React.memo(({inline, className, children, style, ...props}) => {
    // react-markdown's syntax-tree node, not a DOM attribute.
    delete props.node;

    const [copied, setCopied] = useState(false);
    const renderCodeBlock = useContext(CodeBlockRendererContext);
    const codeString = useMemo(() => String(children).replace(/\n$/, ""), [children]);
    const match = /language-(\w+)/.exec(className || "");

    const handleCopy = useCallback(() => {
        void navigator.clipboard.writeText(codeString).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    }, [codeString]);

    if (!inline && match) {
        const drawn = renderCodeBlock?.(codeString, match[1]);

        if (drawn !== undefined) return <>{drawn}</>;

        return (
            <div className="code-wrapper">
                <button className="copy-button" onClick={handleCopy}>
                    {copied ? "Copied" : "Copy"}
                </button>
                <HighlightedCode code={codeString} language={match[1]} />
            </div>
        );
    }

    return <code className={className} style={style} {...props}>{children}</code>;
});

const PreBlock: FC<{children?: ReactNode}> = React.memo(({children}) => <div className="pre-block">{children}</div>);

// A new tab: in this one, the link would take the page away, and the chat box with it.
const Link: FC<React.ComponentPropsWithoutRef<"a"> & ExtraProps> = React.memo(({href, children, ...props}) => {
    delete props.node;

    if (!href?.startsWith("#")) return <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>;

    // The browser would look for the place in the page, not in this text, and change the page's address.
    const goToPlace = (event: React.MouseEvent<HTMLAnchorElement>) => {
        const text = event.currentTarget.closest(".markdown");

        event.preventDefault();

        if (text) findPlace(text, decodeURIComponent(href.slice(1)))?.scrollIntoView();
    };

    return <a href={href} onClick={goToPlace} {...props}>{children}</a>;
});

const Table: FC<React.ComponentPropsWithoutRef<"table"> & ExtraProps> = React.memo(({children}) => (
    <div className="table-scroll"><table>{children}</table></div>
));

// The formulas' element is one of our own, which the library's types don't know.
const COMPONENTS = {pre: PreBlock, code: CodeBlock, a: Link, table: Table, "tex-formula": Formula} as Components;

export const MarkdownRenderer = withShadowStyles(React.memo(({content, codeBlockRenderer, joinsLines = false}:MarkdownRendererProps) => {
    const {marked, formulas} = useMemo(() => markFormulas(content), [content]);
    const plugins = useMemo(() => [remarkGfm, ...(joinsLines ? [] : [keepLineBreaks]), () => placeFormulas(formulas)], [joinsLines, formulas]);

    return (
        <CodeBlockRendererContext.Provider value={codeBlockRenderer}>
            <div className="markdown">
                <ReactMarkdown
                    remarkPlugins={plugins}
                    urlTransform={(url: string) =>
                        url.startsWith("data:") ? url : url
                    }
                    components={COMPONENTS}
                >
                    {marked}
                </ReactMarkdown>
            </div>
        </CodeBlockRendererContext.Provider>
    );
}), styles);
