/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {ATTACHED_TAG} from "./constants";
import {AttachedFile, ChatMessage, FileKind} from "./types";

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "bmp", "webp"]);

const BINARY_EXTENSIONS = new Set([
    "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp",
    "zip", "gz", "rar", "tar", "7z", "bz2", "xz",
    "mp3", "wav", "ogg", "flac", "m4a", "aac", "mp4", "mov", "avi", "mkv", "webm", "m2ts",
    "tif", "tiff", "heic", "ico", "psd", "dcm",
    "exe", "dll", "so", "bin", "iso", "dmg", "apk", "jar", "wasm", "sqlite", "db",
]);

// TypeScript's extensions are also MPEG transport streams' (a .ts recording, an .mts camcorder clip).
const TEXT_OR_VIDEO_EXTENSIONS = new Set(["ts", "mts"]);

const CODE_LANGUAGE_BY_EXTENSION: Record<string, string> = {
    txt: "text", log: "text", env: "text", conf: "text", srt: "text", vtt: "text", gitignore: "text",
    ini: "ini", cfg: "ini", properties: "properties", toml: "toml", yaml: "yaml", yml: "yaml",
    json: "json", jsonc: "json", jsonl: "json", ndjson: "json", geojson: "json",
    csv: "csv", tsv: "text", xml: "xml", svg: "xml", sql: "sql", graphql: "graphql", proto: "protobuf",
    md: "markdown", markdown: "markdown", mdx: "markdown", rst: "text", tex: "latex", diff: "diff", patch: "diff",
    html: "html", htm: "html", vue: "markup", svelte: "markup", css: "css", scss: "scss", sass: "sass", less: "less",
    js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "jsx", ts: "typescript", mts: "typescript", cts: "typescript", tsx: "tsx",
    sh: "bash", bash: "bash", zsh: "bash", bat: "batch", cmd: "batch", ps1: "powershell",
    py: "python", java: "java", c: "c", h: "c", cpp: "cpp", cc: "cpp", hpp: "cpp", cs: "csharp", go: "go", rs: "rust",
    rb: "ruby", php: "php", kt: "kotlin", swift: "swift", scala: "scala", dart: "dart", lua: "lua", pl: "perl", r: "r",
};

const TEXT_MIME_TYPES: Record<string, string> = {
    md: "text/markdown",
    json: "application/json",
    csv: "text/csv",
};

const IMAGE_MIME_SUBTYPES: Record<string, string> = {jpg: "jpeg"};

const TEXT_SNIFF_BYTES = 64 * 1024;

const TEXT_CONTROL_BYTES = new Set([0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x1a, 0x1b]);

export const fileExtension = (name: string): string => (name.includes(".") ? name.split(".").pop()!.toLowerCase() : "");

export const codeLanguageFor = (name: string): string => CODE_LANGUAGE_BY_EXTENSION[fileExtension(name)] ?? "text";

const utf16Encoding = (bytes: Uint8Array): string | undefined => {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";

    return bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : undefined;
};

const isUtf8Text = (bytes: Uint8Array): boolean => {
    try {
        // `stream`: a character cut off where the sniffed start ends isn't an error.
        const text = new TextDecoder("utf-8", {fatal: true}).decode(bytes.subarray(0, TEXT_SNIFF_BYTES), {stream: bytes.length > TEXT_SNIFF_BYTES});

        return !text.includes("\u0000");
    } catch {
        return false;
    }
};

const isEightBitText = (bytes: Uint8Array): boolean => bytes.subarray(0, TEXT_SNIFF_BYTES).every((byte) => byte >= 0x20 || TEXT_CONTROL_BYTES.has(byte));

const looksLikeText = (bytes: Uint8Array): boolean => utf16Encoding(bytes) !== undefined || isUtf8Text(bytes) || isEightBitText(bytes);

const kindByExtension = (extension: string): FileKind | undefined => {
    if (IMAGE_EXTENSIONS.has(extension)) return "image";

    if (TEXT_OR_VIDEO_EXTENSIONS.has(extension)) return undefined;

    if (extension in CODE_LANGUAGE_BY_EXTENSION) return "text";

    return BINARY_EXTENSIONS.has(extension) ? "binary" : undefined;
};

const kindByBytes = (extension: string, bytes: Uint8Array): FileKind => {
    const isText = TEXT_OR_VIDEO_EXTENSIONS.has(extension)
        ? utf16Encoding(bytes) !== undefined || !bytes.subarray(0, TEXT_SNIFF_BYTES).includes(0)
        : looksLikeText(bytes);

    return isText ? "text" : "binary";
};

const fileKind = (name: string, bytes: Uint8Array): FileKind => {
    const extension = fileExtension(name);

    return kindByExtension(extension) ?? kindByBytes(extension, bytes);
};

// The browser's own type only for images and other files: Windows calls a TypeScript file video/mp2t.
export const mimeTypeFor = (name: string, kind: FileKind, browserType: string): string => {
    const extension = fileExtension(name);

    if (kind === "text") return TEXT_MIME_TYPES[extension] ?? "text/plain";

    if (kind === "image") return browserType || `image/${IMAGE_MIME_SUBTYPES[extension] ?? extension}`;

    return browserType || "application/octet-stream";
};

export const base64ToBytes = (base64: string): Uint8Array => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);

    // Not Uint8Array.from with a callback, which takes seconds for a file of 26 MB.
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    return bytes;
};

// A few bytes past the sniffed start, so a longer file is decoded as a stream: a character cut off there isn't an error.
const SNIFF_BASE64_CHARS = Math.ceil((TEXT_SNIFF_BYTES + 4) / 3) * 4;

export const fileKindOfBase64 = (name: string, base64: string): FileKind => fileKind(name, base64ToBytes(base64.slice(0, SNIFF_BASE64_CHARS)));

export const decodeText = (bytes: Uint8Array): string => {
    const utf16 = utf16Encoding(bytes);

    if (utf16) return new TextDecoder(utf16).decode(bytes);

    try {
        return new TextDecoder("utf-8", {fatal: true}).decode(bytes);
    } catch {
        return new TextDecoder(isEightBitText(bytes) ? "windows-1252" : "utf-8").decode(bytes);
    }
};

export const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;

    const kb = bytes / 1024;

    return kb < 1024 ? `${kb.toFixed(1)} KB` : `${(kb / 1024).toFixed(1)} MB`;
};

// A fence longer than any run of backticks in the text, so a Markdown file with code blocks of its own stays one block.
const fencedCode = (text: string, language: string): string => {
    const longestRun = (text.match(/`+/g) ?? []).reduce((longest, run) => Math.max(longest, run.length), 0);
    const fence = "`".repeat(Math.max(3, longestRun + 1));

    return `${fence}${language}\n${text}\n${fence}`;
};

/** `isUnseen`: an image for a model that can't see it. */
export type ReadFile = {file: AttachedFile; base64?: string; isUnseen?: boolean};

export const UNSEEN_IMAGE = "an image that isn't shown to you, because you can't see images";

const fileHeading = (name: string) => `### File name "${name}"\n`;

// An image's number is its place in the message's `images`, after those already there.
export const withAttachedFiles = (text: string, files: ReadFile[], images: string[]): {content: string; images: string[]} => {
    const allImages = [...images];
    const named = text.split(ATTACHED_TAG).join(files.length === 1 ? "the attached file" : "the attached files");
    const sections = files.map(({file, base64, isUnseen}) => {
        if (file.kind === "binary") return `${fileHeading(file.name)}[Binary attachment: ${file.name}]`;

        if (isUnseen) return `${fileHeading(file.name)}[${file.name}: ${UNSEEN_IMAGE}]`;

        if (base64 === undefined) return `${fileHeading(file.name)}[No longer stored: ${file.name}]`;

        if (file.kind === "image") {
            allImages.push(base64);

            return `### Image ${allImages.length} (file name "${file.name}") attached`;
        }

        return fileHeading(file.name) + fencedCode(decodeText(base64ToBytes(base64)), codeLanguageFor(file.name));
    });

    return {content: [named, ...sections].join("\n\n"), images: allImages};
};

export const uniqueName = (name: string, taken: Set<string>): string => {
    if (!taken.has(name)) return name;

    const dot = name.lastIndexOf(".");
    const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
    let number = 2;

    while (taken.has(`${stem}-${number}${extension}`)) number++;

    return `${stem}-${number}${extension}`;
};

export const latestSentFiles = (log: ChatMessage[]): AttachedFile[] | undefined =>
    [...log].reverse().find((msg) => msg.sender === "user" && msg.attachments?.length)?.attachments;

export const attachmentsFor = (text: string, attachedFiles: AttachedFile[]): AttachedFile[] | undefined =>
    text.includes(ATTACHED_TAG) && attachedFiles.length ? [...attachedFiles] : undefined;

export const unusedFileIds = (candidates: AttachedFile[], {log, pending}: {log: ChatMessage[]; pending: AttachedFile[]}): string[] => {
    const used = new Set([...pending, ...log.flatMap((msg) => msg.attachments ?? [])].map(({id}) => id));

    return [...new Set(candidates.map(({id}) => id))].filter((id) => !used.has(id));
};
