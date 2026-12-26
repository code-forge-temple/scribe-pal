/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {referencesWithData} from "./references";
import type {AttachedFile} from "./types";

const FILE: AttachedFile = {id: "f1", name: "notes.md", mimeType: "text/markdown", size: 3, kind: "text"};

describe("the references that can be typed", () => {
    it("are those with data, in a fixed order", () => {
        expect(referencesWithData({capturedText: "", capturedImage: "", attachedFiles: []})).toEqual([]);
        expect(referencesWithData({capturedText: "", capturedImage: "", attachedFiles: [FILE]})).toEqual(["@attached-files"]);
        expect(referencesWithData({capturedText: "a paragraph", capturedImage: "", attachedFiles: []})).toEqual(["@captured-text"]);
        expect(referencesWithData({capturedText: "a paragraph", capturedImage: "data:image/png;base64,AA", attachedFiles: [FILE]}))
            .toEqual(["@captured-text", "@captured-image", "@attached-files"]);
    });
});
