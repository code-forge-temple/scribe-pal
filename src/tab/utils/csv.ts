/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

type CsvRows = {rows: string[][]; hasMore: boolean};

type Field = {value: string; end: number};

const DELIMITERS = [",", ";", "\t"];

// Rows are read from the start of a large file only: an unclosed quote would have the whole of it searched, again for each row.
const MAX_CHARS = 2_000_000;

// Excel separates by ";" where the comma is the decimal mark.
const delimiterOf = (text: string) => {
    const [firstLine] = text.slice(0, 10_000).replace(/"[^"]*"/g, "").split(/[\r\n]/, 1);
    const count = (delimiter: string) => firstLine.split(delimiter).length;

    return DELIMITERS.reduce((best, delimiter) => (count(delimiter) > count(best) ? delimiter : best));
};

const closingQuote = (text: string, start: number) => {
    let end = text.indexOf("\"", start);

    // Inside quotes, "" is one quote.
    while (end !== -1 && text[end + 1] === "\"") end = text.indexOf("\"", end + 2);

    return end;
};

const readField = (text: string, start: number, delimiter: string): Field => {
    const endsAt = (index: number) => index >= text.length || [delimiter, "\n", "\r"].includes(text[index]);

    if (text[start] === "\"") {
        const close = closingQuote(text, start + 1);

        if (close !== -1 && endsAt(close + 1)) return {value: text.slice(start + 1, close).replaceAll("\"\"", "\""), end: close + 1};
    }

    let end = start;

    while (!endsAt(end)) end++;

    return {value: text.slice(start, end), end};
};

const readRow = (text: string, start: number, delimiter: string): {row: string[]; next: number} => {
    const row: string[] = [];
    let at = start;

    for (;;) {
        const {value, end} = readField(text, at, delimiter);

        row.push(value);

        if (text[end] !== delimiter) return {row, next: end + (text.startsWith("\r\n", end) ? 2 : 1)};

        at = end + 1;
    }
};

/** The first rows of a CSV text, separated by commas, semicolons or tabs; empty lines are left out. */
export const parseCsv = (text: string, maxRows: number): CsvRows => {
    const start = text.slice(0, MAX_CHARS);
    const delimiter = delimiterOf(start);
    const rows: string[][] = [];
    let at = 0;

    while (at < start.length && rows.length < maxRows) {
        const {row, next} = readRow(start, at, delimiter);

        if (row.length > 1 || row[0] !== "") rows.push(row);

        at = next;
    }

    // The cut can go through the last row.
    if (at >= start.length && text.length > start.length && rows.length > 1) rows.pop();

    return {rows, hasMore: text.slice(at, at + 1000).trim() !== "" || text.length > start.length};
};
