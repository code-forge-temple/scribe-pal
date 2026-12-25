/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

const SOURCES = ["alphafold", "pdb", "pubchem"] as const;

export type StructureSource = typeof SOURCES[number];

/** A molecule's 3D structure: where it is, and its id there. `name` is what the command's result calls it. */
export type StructureData = {source: StructureSource; id: string; name?: string};

export type StructureFile = {
    /** "Insulin", as its source calls it; none when that couldn't be read. */
    title?: string;
    /** "Homo sapiens", for an AlphaFold DB model. */
    organism?: string;
    text: string;
    format: "cif" | "sdf";
};

export type StructureLoad =
    | {state: "loaded"; file: StructureFile}
    /** Its source has no such structure. */
    | {state: "missing"}
    | {state: "tooLarge"}
    | {state: "failed"; reason: string};

// Only an id of its source's form goes into the addresses it's downloaded from.
const ID_FORMS: Record<StructureSource, RegExp> = {
    // A UniProt accession: uniprot.org/help/accession_numbers
    alphafold: /^(?:[OPQ]\d[A-Z\d]{3}\d|[A-NR-Z]\d(?:[A-Z][A-Z\d]{2}\d){1,2})$/,
    pdb: /^[1-9][A-Z\d]{3}$/,
    pubchem: /^[1-9]\d{0,8}$/,
};

// An id without its source tells it by its form. A number of 4 digits fits two: a PDB ID has letters, so it's PubChem's.
const GUESS_ORDER: StructureSource[] = ["alphafold", "pubchem", "pdb"];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const sourceOf = (given: unknown, id: string): StructureSource | undefined => {
    if (given === undefined || given === null) return GUESS_ORDER.find((source) => ID_FORMS[source].test(id));

    const named = SOURCES.find((source) => source === String(given).trim().toLowerCase());

    return named && ID_FORMS[named].test(id) ? named : undefined;
};

/** {"source": "alphafold", "id": "P01308", "name": "Insulin"}, as Agentic Signal's structure cards hold it; undefined for anything else. */
export const readStructure = (data: unknown): StructureData | undefined => {
    if (!isRecord(data) || (typeof data.id !== "string" && typeof data.id !== "number")) return undefined;

    const id = String(data.id).trim().toUpperCase();
    const source = sourceOf(data.source, id);
    const name = typeof data.name === "string" ? data.name.trim() : "";

    return source && {source, id, ...(name ? {name} : {})};
};

type SourceInfo = {
    label: string;
    page: (id: string) => string;
    /** Named beside its credit, as the licence asks. */
    licence?: {name: string; url: string};
};

export const STRUCTURE_SOURCES: Record<StructureSource, SourceInfo> = {
    alphafold: {
        label: "AlphaFold DB",
        page: (id) => `https://alphafold.ebi.ac.uk/entry/${id}`,
        licence: {name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/"},
    },
    pdb: {label: "PDB", page: (id) => `https://www.rcsb.org/structure/${id}`},
    pubchem: {label: "PubChem", page: (id) => `https://pubchem.ncbi.nlm.nih.gov/compound/${id}`},
};

/** "AlphaFold DB P01308" */
export const structureReference = ({source, id}: StructureData) => `${STRUCTURE_SOURCES[source].label} ${id}`;
