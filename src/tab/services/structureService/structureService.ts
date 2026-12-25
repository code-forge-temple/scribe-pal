/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {StructureData, StructureFile, StructureLoad, StructureSource} from "../../utils/structureData";

class NotFound extends Error {}

class TooLarge extends Error {}

// 3Dmol.js reads the file on the page's own thread, which 6 MB block for 2 s. Most proteins take under 1 MB, a ribosome tens.
const MAX_CHARS = 8_000_000;

const ALPHAFOLD = "https://alphafold.ebi.ac.uk/";

const fetchOk = async (url: string) => {
    const response = await fetch(url);

    if (response.status === 404) throw new NotFound();

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    return response;
};

/** Read as it comes in, and given up once it's too large: the servers don't always say how long a file is. */
const fetchText = async (url: string) => {
    const {body} = await fetchOk(url);

    if (!body) return "";

    const reader = body.getReader();
    const decoder = new TextDecoder();
    let text = "";

    for (let part = await reader.read(); !part.done; part = await reader.read()) {
        text += decoder.decode(part.value, {stream: true});

        if (text.length > MAX_CHARS) {
            void reader.cancel();

            throw new TooLarge();
        }
    }

    return text;
};

const at = (value: unknown, ...keys: (string | number)[]): unknown => (
    keys.reduce<unknown>((inner, key) => (typeof inner === "object" && inner !== null ? (inner as Record<string | number, unknown>)[key] : undefined), value)
);

const textAt = (value: unknown, ...keys: (string | number)[]) => {
    const found = at(value, ...keys);

    return typeof found === "string" && found ? found : undefined;
};

const fetchJson = async (url: string): Promise<unknown> => (await fetchOk(url)).json();

/** The structure shows without it, so its failure is no error. */
const fetchTitle = (url: string, ...keys: (string | number)[]) => fetchJson(url).then((answer) => textAt(answer, ...keys), () => undefined);

const DOWNLOADS: Record<StructureSource, (id: string) => Promise<StructureFile>> = {
    alphafold: async (id) => {
        const models = await fetchJson(`${ALPHAFOLD}api/prediction/${id}`);

        if (at(models, 0) === undefined) throw new NotFound();

        const url = textAt(models, 0, "cifUrl");

        if (!url?.startsWith(ALPHAFOLD)) throw new Error("its answer names no file of its own");

        return {title: textAt(models, 0, "uniprotDescription"), organism: textAt(models, 0, "organismScientificName"), text: await fetchText(url), format: "cif"};
    },
    pdb: async (id) => {
        const [text, title] = await Promise.all([
            fetchText(`https://files.rcsb.org/download/${id}.cif`),
            fetchTitle(`https://data.rcsb.org/rest/v1/core/entry/${id}`, "struct", "title"),
        ]);

        return {title, text, format: "cif"};
    },
    pubchem: async (id) => {
        const compound = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${id}`;
        const [text, title] = await Promise.all([
            fetchText(`${compound}/record/SDF?record_type=3d`),
            fetchTitle(`${compound}/property/Title/JSON`, "PropertyTable", "Properties", 0, "Title"),
        ]);

        return {title, text, format: "sdf"};
    },
};

export const downloadStructure = async ({source, id}: StructureData): Promise<StructureLoad> => {
    try {
        return {state: "loaded", file: await DOWNLOADS[source](id)};
    } catch (error) {
        if (error instanceof NotFound) return {state: "missing"};

        if (error instanceof TooLarge) return {state: "tooLarge"};

        return {state: "failed", reason: error instanceof Error ? error.message : String(error)};
    }
};
