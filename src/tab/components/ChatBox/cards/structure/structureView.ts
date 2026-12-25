/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import type {GLViewer} from "3dmol";
import {MESSAGE_TYPES} from "../../../../../common/constants";
import {polyfillRuntimeSendMessage} from "../../../../privilegedAPIs/privilegedAPIs";
import type {StructureFile, StructureSource} from "../../../../utils/structureData";
import type {ErrorResponse} from "../../../../utils/types";
import {styleStructure} from "./structureStyle";

type Library = typeof import("3dmol");

declare global {
    // Set by 3dmol.js in the extension's own world: the page doesn't see it.
    var $3Dmol: Library | undefined;
}

const askForLibrary = async (): Promise<Library> => {
    const response = await polyfillRuntimeSendMessage<{success: true} | ErrorResponse | undefined>({type: MESSAGE_TYPES.LOAD_3D_LIBRARY});

    if (!globalThis.$3Dmol) throw new Error(response && !response.success ? response.error : "the 3D library didn't load");

    return globalThis.$3Dmol;
};

let loading: Promise<Library> | undefined;

/** 0.6 MB, so it comes only once a structure is shown: the service worker puts it into the page. */
export const load3dLibrary = () => {
    loading ??= askForLibrary().catch((error: unknown) => {
        // The next view asks again.
        loading = undefined;

        throw error;
    });

    return loading;
};

/** Its angle and zoom, as 3Dmol's setView takes them. */
export type ViewAngle = number[];

export type StructureView = {
    zoom: (factor: number) => void;
    angle: () => ViewAngle;
    /** Returns how it was left. */
    free: () => LeftView;
};

export type LeftView = {angle: ViewAngle; picture?: string};

// The code blocks' background, in both themes: a molecule's light colors need a dark one.
const BACKGROUND = "#282c34";

// zoomTo leaves room for the corners of a box around the molecule, which a protein doesn't reach.
const PROTEIN_ZOOM = 1.2;

const freeViewer = (viewer: GLViewer) => {
    const context = viewer.getRenderer().getContext() as WebGLRenderingContext | null;
    // Where the browser lets it, 3Dmol draws every view through one context: losing that would blank the others.
    const isItsOwn = context?.canvas === viewer.getCanvas();

    viewer.destroy();

    if (isItsOwn) context?.getExtension("WEBGL_lose_context")?.loseContext();
};

const createViewer = (library: Library, container: HTMLElement) => {
    try {
        // Not freed by 3Dmol itself once its element leaves the page: its picture is taken first.
        return library.createViewer(container, {backgroundColor: BACKGROUND, backgroundAlpha: 1, antialias: true, autoDestroy: false});
    } catch {
        throw new Error("this browser offers no 3D graphics (WebGL) now");
    }
};

type Drawn = {source: StructureSource; file: StructureFile; angle?: ViewAngle};

export const drawStructure = (library: Library, container: HTMLElement, {source, file, angle}: Drawn): StructureView => {
    const viewer = createViewer(library, container);

    try {
        if (!viewer.addModel(file.text, file.format).selectedAtoms({}).length) throw new Error("the file has no atoms");

        styleStructure(viewer, source);

        if (angle) viewer.setView(angle);
        else viewer.zoomTo().zoom(source === "pubchem" ? 1 : PROTEIN_ZOOM);

        viewer.render();
    } catch (error) {
        freeViewer(viewer);

        throw error;
    }

    return {
        zoom: (factor) => { viewer.zoom(factor, 150); },
        angle: () => viewer.getView(),
        free: () => {
            const left = {angle: viewer.getView(), picture: viewer.pngURI()};

            freeViewer(viewer);

            return left;
        },
    };
};
