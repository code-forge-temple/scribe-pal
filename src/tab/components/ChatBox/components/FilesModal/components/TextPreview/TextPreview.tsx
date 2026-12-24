/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useMemo} from "react";
import {codeLanguageFor, fileExtension} from "../../../../../../utils/attachedFiles";
import {parseCsv} from "../../../../../../utils/csv";
import {withShadowStyles} from "../../../../../../utils/withShadowStyles";
import {HighlightedCode} from "../../../../../HighlightedCode";
import {MarkdownRenderer} from "../../../../../MarkdownRenderer";
import styles from "./TextPreview.scss?inline";

type TextPreviewProps = {name: string; text: string};

// Above these, formatting would freeze the page for a while: the text is shown plain, or cut.
const MAX_FORMATTED_CHARS = 100_000;
const MAX_ROWS = 500;
const MAX_COLUMNS = 50;

const PlainText = ({text}: {text: string}) => <textarea className="textarea" name="fileContent" aria-label="File content" value={text} readOnly={true} />;

const TablePreview = ({text}: {text: string}) => {
    const {rows: [header = [], ...rows], hasMore} = useMemo(() => parseCsv(text, MAX_ROWS + 1), [text]);
    const width = [header, ...rows].reduce((widest, {length}) => Math.max(widest, length), 0);
    const columns = Array.from({length: Math.min(width, MAX_COLUMNS)}, (_, column) => column);
    const cut = [hasMore && `${MAX_ROWS} rows`, width > MAX_COLUMNS && `${MAX_COLUMNS} columns`].filter(Boolean).join(" and ");

    if (!header.length) return <PlainText text={text} />;

    return (
        <div className="file-preview table-preview">
            {cut && <p className="table-cut" role="note">Only the first {cut} are shown.</p>}
            <table>
                <thead>
                    <tr>{columns.map((column) => <th key={column}>{header[column]}</th>)}</tr>
                </thead>
                <tbody>
                    {rows.map((row, index) => <tr key={index}>{columns.map((column) => <td key={column}>{row[column]}</td>)}</tr>)}
                </tbody>
            </table>
        </div>
    );
};

/** A text file as its kind reads best: Markdown formatted, CSV as a table, code in colour. */
export const TextPreview = withShadowStyles(({name, text}: TextPreviewProps) => {
    const language = codeLanguageFor(name);

    if (["csv", "tsv"].includes(fileExtension(name))) return <TablePreview text={text} />;

    if (language === "text" || text.length > MAX_FORMATTED_CHARS) return <PlainText text={text} />;

    if (language === "markdown") return <div className="file-preview"><MarkdownRenderer content={text} joinsLines={true} /></div>;

    return (
        <div className="file-preview code-preview">
            <HighlightedCode code={text} language={language} style={{margin: 0, borderRadius: 0, overflow: "visible", minWidth: "max-content", minHeight: "100%"}} />
        </div>
    );
}, styles);
