/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useState, useCallback, useMemo, FC, ReactNode, createContext, useContext} from "react";
import ReactMarkdown, {ExtraProps} from "react-markdown";
import remarkGfm from "remark-gfm";
import SyntaxHighlighter from "react-syntax-highlighter/dist/esm/prism";
import oneDark from "react-syntax-highlighter/dist/esm/styles/prism/one-dark";
import {keepLineBreaks} from "./keepLineBreaks";
import styles from "./MarkdownRenderer.scss?inline";
import {withShadowStyles} from "../../utils/withShadowStyles";

// Draws a fenced block given its text and language, or returns undefined to leave it code.
export type CodeBlockRenderer = (code: string, language: string) => ReactNode | undefined;

interface MarkdownRendererProps {
    content: string;
    codeBlockRenderer?: CodeBlockRenderer;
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
                <SyntaxHighlighter style={oneDark} language={match[1]} {...props}>
                    {codeString}
                </SyntaxHighlighter>
            </div>
        );
    }

    return <code className={className} style={style} {...props}>{children}</code>;
});

const PreBlock: FC<{children?: ReactNode}> = React.memo(({children}) => <div className="pre-block">{children}</div>);

// A new tab: in this one, the link would take the page away, and the chat box with it.
const Link: FC<React.ComponentPropsWithoutRef<"a"> & ExtraProps> = React.memo(({href, children, ...props}) => {
    delete props.node;

    // A footnote's link goes to a place in the reply.
    const newTab = href?.startsWith("#") ? {} : {target: "_blank", rel: "noopener noreferrer"};

    return <a href={href} {...newTab} {...props}>{children}</a>;
});

const Table: FC<React.ComponentPropsWithoutRef<"table"> & ExtraProps> = React.memo(({children}) => (
    <div className="table-scroll"><table>{children}</table></div>
));

export const MarkdownRenderer = withShadowStyles(React.memo(({content, codeBlockRenderer}:MarkdownRendererProps) => {
    const components = useMemo(() => ({
        pre: PreBlock,
        code: CodeBlock,
        a: Link,
        table: Table
    }), []);

    return (
        <CodeBlockRendererContext.Provider value={codeBlockRenderer}>
            <div className="markdown">
                <ReactMarkdown
                    remarkPlugins={[remarkGfm, keepLineBreaks]}
                    urlTransform={(url: string) =>
                        url.startsWith("data:") ? url : url
                    }
                    components={components}
                >
                    {content}
                </ReactMarkdown>
            </div>
        </CodeBlockRendererContext.Provider>
    );
}), styles);
