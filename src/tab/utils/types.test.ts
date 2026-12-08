/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {MESSAGE_TYPES} from "../../common/constants";
import {
    isAttachedFile,
    isDeleteAttachedFilesMessageData,
    isFetchAiResponseMessageData,
    isReadAttachedFileMessageData,
    isStartCommandMessageData,
    isStoreAttachedFileMessageData
} from "./types";

const FILE = {id: "f1", name: "a.png", mimeType: "image/png", size: 10, kind: "image"};

const aiRequest = (extra: Record<string, unknown> = {}) => ({
    type: MESSAGE_TYPES.FETCH_AI_RESPONSE,
    model: "m",
    messages: [{role: "user", content: "hi", files: [FILE]}],
    ...extra,
});

describe("the background's checks", () => {
    it("take an attached file only with all its fields, of a known kind", () => {
        expect(isAttachedFile(FILE)).toBe(true);
        expect(isAttachedFile({...FILE, kind: "video"})).toBe(false);
        expect(isAttachedFile({name: "old.txt", content: "text kept before files were stored apart"})).toBe(false);
    });

    it("refuse a chat request whose files, thinking or numbers aren't what it expects", () => {
        expect(isFetchAiResponseMessageData(aiRequest())).toBe(true);
        expect(isFetchAiResponseMessageData(aiRequest({think: "medium", temperature: 0.5, contextWindow: 8192, keepModelSystem: true}))).toBe(true);
        expect(isFetchAiResponseMessageData(aiRequest({messages: [{role: "user", content: "hi", files: [{name: "old.txt"}]}]}))).toBe(false);
        expect(isFetchAiResponseMessageData(aiRequest({think: "extreme"}))).toBe(false);
        expect(isFetchAiResponseMessageData(aiRequest({temperature: "warm"}))).toBe(false);
    });

    it("take a command body whose files carry their bytes or a stored file's key", () => {
        const start = (files: unknown[]) => ({type: MESSAGE_TYPES.START_COMMAND, command: "x", body: {type: "markdown-and-files", value: {text: "t", files}}});

        expect(isStartCommandMessageData(start([{name: "a.png", base64: "QQ=="}, {name: "b.txt", fileId: "f1"}]))).toBe(true);
        expect(isStartCommandMessageData(start([{name: "c.txt"}]))).toBe(false);
    });

    it("check the file store's requests", () => {
        expect(isStoreAttachedFileMessageData({base64: "QQ=="})).toBe(true);
        expect(isStoreAttachedFileMessageData({base64: 1})).toBe(false);
        expect(isReadAttachedFileMessageData({id: "f1"})).toBe(true);
        expect(isDeleteAttachedFilesMessageData({ids: ["f1", "f2"]})).toBe(true);
        expect(isDeleteAttachedFilesMessageData({ids: ["f1", 2]})).toBe(false);
    });
});
