/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import type {AtomSpec, GLViewer} from "3dmol";
import type {StructureSource} from "../../../../utils/structureData";

/** How sure AlphaFold is of a part (its pLDDT score, 0 to 100), in its own pages' colors; each band holds the scores above `above`. */
export const CONFIDENCE_BANDS = [
    {above: 90, color: "#0053d6", name: "very high"},
    {above: 70, color: "#65cbf3", name: "high"},
    {above: 50, color: "#ffdb13", name: "low"},
    {above: -Infinity, color: "#ff7d45", name: "very low"},
];

// Its models keep the score where a measured structure has its B-factor.
const confidenceColor = ({b = 0}: AtomSpec) => CONFIDENCE_BANDS.find(({above}) => b > above)?.color;

// What is bound to a measured protein, such as a drug; water isn't shown.
const BOUND = {hetflag: true, not: {resn: ["HOH", "WAT", "DOD"]}};

/** Atoms bound on their own, such as insulin's zinc: a stick needs two. */
const loneIons = (viewer: GLViewer) => {
    const atoms = viewer.selectedAtoms(BOUND);
    const residueOf = ({chain, resi, resn}: AtomSpec) => `${chain}:${resi}:${resn}`;
    const sizes = new Map<string, number>();

    for (const atom of atoms) sizes.set(residueOf(atom), (sizes.get(residueOf(atom)) ?? 0) + 1);

    return atoms.flatMap((atom) => (sizes.get(residueOf(atom)) === 1 && atom.index !== undefined ? [atom.index] : []));
};

const STYLES: Record<StructureSource, (viewer: GLViewer) => void> = {
    alphafold: (viewer) => { viewer.setStyle({}, {cartoon: {colorfunc: confidenceColor}}); },
    pdb: (viewer) => {
        viewer.setStyle({}, {cartoon: {colorscheme: "chain"}});
        viewer.addStyle(BOUND, {stick: {radius: 0.2}});

        const ions = loneIons(viewer);

        // None would be every atom.
        if (ions.length) viewer.setStyle({index: ions}, {sphere: {radius: 1, colorscheme: "Jmol"}});
    },
    pubchem: (viewer) => { viewer.setStyle({}, {stick: {radius: 0.14}, sphere: {scale: 0.25}}); },
};

export const styleStructure = (viewer: GLViewer, source: StructureSource) => STYLES[source](viewer);
