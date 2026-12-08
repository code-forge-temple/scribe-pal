/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {
    attachmentsFor,
    base64ToBytes,
    codeLanguageFor,
    decodeText,
    fileExtension,
    fileKindOfBase64,
    formatFileSize,
    latestSentFiles,
    mimeTypeFor,
    uniqueName,
    unusedFileIds,
    withAttachedFiles
} from "./attachedFiles";
import {AttachedFile, ChatMessage, FileKind} from "./types";

const toBase64 = (bytes: Uint8Array): string => {
    let binary = "";

    for (const byte of bytes) binary += String.fromCharCode(byte);

    return btoa(binary);
};

const textBase64 = (text: string) => toBase64(new TextEncoder().encode(text));

const file = (name: string, kind: FileKind, id = name): AttachedFile => ({id, name, mimeType: "text/plain", size: 1, kind});

const userMessage = (id: string, attachments?: AttachedFile[]): ChatMessage => ({id, sender: "user", text: "q", ...(attachments ? {attachments} : {})});

describe("file kinds", () => {
    it("go by the extension when it says something", () => {
        expect(fileKindOfBase64("notes.md", textBase64("# Notes"))).toBe("text");
        expect(fileKindOfBase64("pic.PNG", toBase64(new Uint8Array([137, 80, 78, 71])))).toBe("image");
        expect(fileKindOfBase64("report.pdf", textBase64("%PDF-1.4 looks like text"))).toBe("binary");
    });

    it("go by the bytes when the extension says nothing: text without NUL bytes, anything else binary", () => {
        expect(fileKindOfBase64("README", textBase64("Read me first.\n"))).toBe("text");
        expect(fileKindOfBase64("blob.xyz", toBase64(new Uint8Array([0, 1, 2, 3, 0, 255])))).toBe("binary");
    });

    it("read a .ts file as TypeScript unless its bytes are video", () => {
        expect(fileKindOfBase64("data.ts", textBase64("const answer = 42;\n"))).toBe("text");
        expect(fileKindOfBase64("clip.ts", toBase64(new Uint8Array([0x47, 0, 0x11, 0, 0, 0])))).toBe("binary");
    });

    it("read a long UTF-8 file as text even when the sniffed start cuts a character in two", () => {
        // Three bytes each, so the 64 KB start ends inside one.
        const text = "€".repeat(30000);

        expect(fileKindOfBase64("long.unknown", textBase64(text))).toBe("text");
    });
});

describe("file names and types", () => {
    it("take the extension in lower case, the last one, none for a name without a dot", () => {
        expect(fileExtension("Archive.TAR.GZ")).toBe("gz");
        expect(fileExtension(".gitignore")).toBe("gitignore");
        expect(fileExtension("README")).toBe("");
    });

    it("name the code block language by extension, text otherwise", () => {
        expect(codeLanguageFor("app.tsx")).toBe("tsx");
        expect(codeLanguageFor("notes.weird")).toBe("text");
    });

    it("type a text file by its extension, never by the browser's video/mp2t for .ts", () => {
        expect(mimeTypeFor("notes.md", "text", "")).toBe("text/markdown");
        expect(mimeTypeFor("data.ts", "text", "video/mp2t")).toBe("text/plain");
        expect(mimeTypeFor("scan.jpg", "image", "")).toBe("image/jpeg");
        expect(mimeTypeFor("scan.png", "image", "image/png")).toBe("image/png");
        expect(mimeTypeFor("report.pdf", "binary", "application/pdf")).toBe("application/pdf");
        expect(mimeTypeFor("blob.bin", "binary", "")).toBe("application/octet-stream");
    });

    it("read sizes in B, KB and MB", () => {
        expect(formatFileSize(512)).toBe("512 B");
        expect(formatFileSize(2048)).toBe("2.0 KB");
        expect(formatFileSize(47 * 1024 * 1024)).toBe("47.0 MB");
    });
});

describe("decoding text", () => {
    it("reads UTF-8, UTF-16 with its byte order mark, and Windows-1252", () => {
        expect(decodeText(base64ToBytes(textBase64("héllo")))).toBe("héllo");
        expect(decodeText(new Uint8Array([0xff, 0xfe, 0x68, 0x00, 0x69, 0x00]))).toBe("hi");
        expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe("café");
    });
});

describe("the message the model gets", () => {
    it("names the files in place of the tag, then a text file in a code block, an image by its heading, any other file by name", () => {
        const {content, images} = withAttachedFiles("what is in @attached-files?", [
            {file: file("notes.md", "text"), base64: textBase64("# Notes")},
            {file: file("pic.png", "image"), base64: "UElD"},
            {file: file("report.pdf", "binary")},
        ], []);

        expect(content).toBe([
            "what is in the attached files?",
            "### File name \"notes.md\"\n```markdown\n# Notes\n```",
            "### Image 1 (file name \"pic.png\") attached",
            "### File name \"report.pdf\"\n[Binary attachment: report.pdf]",
        ].join("\n\n"));
        expect(images).toEqual(["UElD"]);
    });

    it("says \"the attached file\" for one file, and numbers images after those already in the message", () => {
        const {content, images} = withAttachedFiles("see @attached-files", [{file: file("b.png", "image"), base64: "Qg=="}], ["QQ=="]);

        expect(content.startsWith("see the attached file\n\n### Image 2 (file name \"b.png\") attached")).toBe(true);
        expect(images).toEqual(["QQ==", "Qg=="]);
    });

    it("fences a Markdown file with code blocks of its own with a longer fence, so it stays one block", () => {
        const {content} = withAttachedFiles("@attached-files", [{file: file("doc.md", "text"), base64: textBase64("```bash\nnpm start\n```")}], []);

        expect(content).toContain("````markdown\n```bash\nnpm start\n```\n````");
    });

    it("says a file is gone when its bytes weren't found, but still names a binary file without reading it", () => {
        const {content} = withAttachedFiles("@attached-files", [{file: file("x.txt", "text")}, {file: file("y.pdf", "binary")}], []);

        expect(content).toContain("[No longer stored: x.txt]");
        expect(content).toContain("[Binary attachment: y.pdf]");
    });
});

describe("files and messages", () => {
    it("gives a second notes.md the next free number", () => {
        expect(uniqueName("notes.md", new Set(["other.md"]))).toBe("notes.md");
        expect(uniqueName("notes.md", new Set(["notes.md", "notes-2.md"]))).toBe("notes-3.md");
        expect(uniqueName("README", new Set(["README"]))).toBe("README-2");
    });

    it("attaches a copy of the files only when the text has the tag and there are some", () => {
        const files = [file("a.txt", "text")];

        expect(attachmentsFor("see @attached-files", files)).toEqual(files);
        expect(attachmentsFor("see @attached-files", files)).not.toBe(files);
        expect(attachmentsFor("no tag here", files)).toBeUndefined();
        expect(attachmentsFor("see @attached-files", [])).toBeUndefined();
    });

    it("finds the files of the latest user message that sent some", () => {
        const first = [file("a.png", "image")];
        const second = [file("b.png", "image")];

        expect(latestSentFiles([userMessage("1", first), userMessage("2", second), userMessage("3")])).toBe(second);
        expect(latestSentFiles([userMessage("1"), {id: "2", sender: "ScribePal", text: "x", attachments: first}])).toBeUndefined();
    });

    it("lets go only of files neither the chat nor the waiting list still uses", () => {
        const kept = file("kept.png", "image");
        const pending = file("pending.png", "image");
        const gone = file("gone.png", "image");

        expect(unusedFileIds([kept, pending, gone, gone], {log: [userMessage("1", [kept])], pending: [pending]})).toEqual(["gone.png"]);
    });
});
