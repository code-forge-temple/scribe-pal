/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {RefObject, useContext, useRef} from "react";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import {STRUCTURE_SOURCES, StructureData, StructureFile, structureReference} from "../../../../utils/structureData";
import {CardFrame, CardNote} from "../CardFrame";
import {OpenLargeContext} from "../openLarge";
import styles from "./StructureCard.scss?inline";
import {CONFIDENCE_BANDS} from "./structureStyle";
import type {StructureView, ViewAngle} from "./structureView";
import {useStructureLoad} from "./useStructureLoad";
import {useStructureView} from "./useStructureView";

const ZOOM_STEP = 1.25;

const missingText = ({source, id}: StructureData) => (source === "pubchem"
    ? `PubChem has no 3D model of ${id}: it has none for large or very flexible molecules.`
    : `${STRUCTURE_SOURCES[source].label} has no structure with the ID ${id}.`);

type NoFile = Exclude<ReturnType<typeof useStructureLoad>, {state: "loaded"}>;

const failureText = (structure: StructureData, load: Exclude<NoFile, {state: "loading"}>) => {
    const {label} = STRUCTURE_SOURCES[structure.source];

    switch (load.state) {
        case "missing": return missingText(structure);
        case "tooLarge": return `This structure is too large to draw here. You can see it at ${label}, linked below.`;
        default: return `The structure couldn't be downloaded from ${label}: ${load.reason}.`;
    }
};

const Heading = ({structure, file}: {structure: StructureData; file?: StructureFile}) => {
    const reference = structureReference(structure);
    // Its source's name first: a wrong id shows at once.
    const title = file?.title ?? structure.name ?? reference;

    return (
        <>
            <span className="card-title">{title}</span>
            <span className="structure-about">{[file?.organism, title === reference ? undefined : reference].filter(Boolean).join(" · ")}</span>
        </>
    );
};

const WithoutFile = ({structure, load}: {structure: StructureData; load: NoFile}) => (load.state === "loading"
    ? <span className="structure-stage waiting"><CardNote role="status">Downloading the structure…</CardNote></span>
    : <CardNote>{failureText(structure, load)}</CardNote>
);

const Confidence = () => (
    <span className="structure-confidence">
        AlphaFold&apos;s confidence:
        {CONFIDENCE_BANDS.map(({name, color}) => <span key={name}><span className="structure-color" style={{background: color}} />{name}</span>)}
    </span>
);

const Credits = ({source, id}: StructureData) => {
    const {label, page, licence} = STRUCTURE_SOURCES[source];

    return (
        <span>
            From <a href={page(id)} target="_blank" rel="noopener noreferrer">{label}</a>
            {licence && <>, <a href={licence.url} target="_blank" rel="noopener noreferrer">{licence.name}</a></>}
        </span>
    );
};

type StageProps = {
    viewRef: RefObject<StructureView | undefined>;
    structure: StructureData;
    file: StructureFile;
    startAngle?: ViewAngle;
};

const Stage = ({viewRef, structure, file, startAngle}: StageProps) => {
    const containerRef = useRef<HTMLSpanElement>(null);
    const {picture, error} = useStructureView({containerRef, viewRef, structure, file, startAngle});

    return (
        <span className="structure-stage">
            <span
                ref={containerRef}
                className="structure-view"
                role="img"
                aria-label={`3D structure: ${file.title ?? structureReference(structure)}`}
                // 3Dmol hears the button let go only in the page's body, which can end above the pointer: the structure would go on turning.
                onPointerDown={(event) => (event.target as Element).setPointerCapture(event.pointerId)}
            />
            {picture && <img className="structure-picture" src={picture} alt="" />}
            {error && <CardNote>It can&apos;t be drawn here: {error}.</CardNote>}
            <span className="structure-zoom">
                <button title="Zoom in" aria-label="Zoom in" onClick={() => viewRef.current?.zoom(ZOOM_STEP)}>+</button>
                <button title="Zoom out" aria-label="Zoom out" onClick={() => viewRef.current?.zoom(1 / ZOOM_STEP)}>−</button>
            </span>
        </span>
    );
};

type StructureCardProps = {
    structure: StructureData;
    /** For a large card, from the one it was opened from. */
    large?: {file: StructureFile; startAngle?: ViewAngle};
};

/** A molecule in 3D: drag to turn it, wheel to zoom. */
export const StructureCard = withShadowStyles(({structure, large}: StructureCardProps) => {
    const load = useStructureLoad(structure, large?.file);
    const openLarge = useContext(OpenLargeContext);
    const viewRef = useRef<StructureView | undefined>(undefined);
    const file = load.state === "loaded" ? load.file : undefined;
    // Also while it's on its way: the card mustn't grow when it comes, out of the chat's view.
    const hasLegend = structure.source === "alphafold" && (file !== undefined || load.state === "loading");

    return (
        <CardFrame
            className="structure-card"
            isLarge={large !== undefined}
            onEnlarge={file && (() => openLarge(<StructureCard structure={structure} large={{file, startAngle: viewRef.current?.angle()}} />))}
        >
            <Heading structure={structure} file={file} />
            {load.state === "loaded"
                ? <Stage viewRef={viewRef} structure={structure} file={load.file} startAngle={large?.startAngle} />
                : <WithoutFile structure={structure} load={load} />}
            {hasLegend && <Confidence />}
            <span className="structure-foot">
                <span>{file && "Drag to turn, wheel to zoom"}</span>
                <Credits {...structure} />
            </span>
        </CardFrame>
    );
}, styles);
