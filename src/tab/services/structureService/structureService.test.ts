/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {downloadStructure} from "./structureService";

const answers = new Map<string, () => Response>();

const answer = (url: string, body: unknown, status = 200) => {
    answers.set(url, () => new Response(typeof body === "string" ? body : JSON.stringify(body), {status}));
};

const PREDICTION = "https://alphafold.ebi.ac.uk/api/prediction/P01308";
const CAFFEINE = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/2519";

describe("a structure's download", () => {
    beforeEach(() => {
        answers.clear();
        vi.stubGlobal("fetch", vi.fn(async (url: string) => {
            const respond = answers.get(url);

            if (!respond) throw new TypeError("Failed to fetch");

            return respond();
        }));
    });

    afterEach(() => { vi.unstubAllGlobals(); });

    it("follows AlphaFold's answer to the model's file", async () => {
        answer(PREDICTION, [{cifUrl: "https://alphafold.ebi.ac.uk/files/P01308.cif", uniprotDescription: "Insulin", organismScientificName: "Homo sapiens"}]);
        answer("https://alphafold.ebi.ac.uk/files/P01308.cif", "data_P01308 é");
        expect(await downloadStructure({source: "alphafold", id: "P01308"}))
            .toEqual({state: "loaded", file: {title: "Insulin", organism: "Homo sapiens", text: "data_P01308 é", format: "cif"}});
    });

    it("follows it nowhere else", async () => {
        answer(PREDICTION, [{cifUrl: "https://alphafold.ebi.ac.uk.example.com/files/P01308.cif"}]);
        expect(await downloadStructure({source: "alphafold", id: "P01308"})).toMatchObject({state: "failed"});
        expect(fetch).toHaveBeenCalledOnce();
    });

    it("takes the name its source gives, and does without one", async () => {
        answer("https://files.rcsb.org/download/4INS.cif", "data_4INS");
        answer("https://data.rcsb.org/rest/v1/core/entry/4INS", {struct: {title: "PIG INSULIN"}});
        answer(`${CAFFEINE}/record/SDF?record_type=3d`, "2519");
        expect(await downloadStructure({source: "pdb", id: "4INS"})).toEqual({state: "loaded", file: {title: "PIG INSULIN", text: "data_4INS", format: "cif"}});
        expect(await downloadStructure({source: "pubchem", id: "2519"})).toEqual({state: "loaded", file: {title: undefined, text: "2519", format: "sdf"}});
    });

    it("says when there is none, it's too large, or it failed", async () => {
        answer(PREDICTION, []);
        answer("https://files.rcsb.org/download/4V6X.cif", "x".repeat(8_000_001));
        answer("https://files.rcsb.org/download/1ABC.cif", "down", 503);
        answer(`${CAFFEINE}/record/SDF?record_type=3d`, "none", 404);
        expect(await downloadStructure({source: "alphafold", id: "P01308"})).toEqual({state: "missing"});
        expect(await downloadStructure({source: "pubchem", id: "2519"})).toEqual({state: "missing"});
        expect(await downloadStructure({source: "pdb", id: "4V6X"})).toEqual({state: "tooLarge"});
        expect(await downloadStructure({source: "pdb", id: "1ABC"})).toEqual({state: "failed", reason: "HTTP 503"});
        expect(await downloadStructure({source: "pdb", id: "9XYZ"})).toEqual({state: "failed", reason: "Failed to fetch"});
    });
});
