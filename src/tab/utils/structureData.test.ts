/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {readStructure} from "./structureData";

describe("a structure in a command's result", () => {
    it.each([
        [{source: "alphafold", id: "P01308", name: "Insulin"}, {source: "alphafold", id: "P01308", name: "Insulin"}],
        [{source: " AlphaFold ", id: " p01308 ", name: " "}, {source: "alphafold", id: "P01308"}],
        [{source: "pdb", id: "4ins"}, {source: "pdb", id: "4INS"}],
        [{source: "pubchem", id: 2519}, {source: "pubchem", id: "2519"}],
        [{id: "A0A024R161"}, {source: "alphafold", id: "A0A024R161"}],
        [{id: "4INS"}, {source: "pdb", id: "4INS"}],
        [{source: null, id: "2519"}, {source: "pubchem", id: "2519"}],
    ])("is read from %j", (data, structure) => {
        expect(readStructure(data)).toEqual(structure);
    });

    it.each([
        [{source: "pdb", id: "P01308"}],
        [{source: "pubchem", id: "../../etc"}],
        [{source: "alphafold", id: "P01308/../x"}],
        [{source: "elsewhere", id: "4INS"}],
        [{id: "insulin"}],
        [{source: "pdb"}],
        ["4INS"],
        [null],
    ])("isn't one in %j", (data) => {
        expect(readStructure(data)).toBeUndefined();
    });
});
