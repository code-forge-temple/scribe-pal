/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

// @vitest-environment jsdom
import React, {ReactElement} from "react";
import {act, fireEvent, render, screen} from "@testing-library/react";
import {beforeEach, describe, expect, it, vi} from "vitest";
import {MESSAGE_TYPES} from "../../../../../common/constants";
import type {StructureData, StructureLoad} from "../../../../utils/structureData";
import {OpenLargeContext} from "../openLarge";
import {StructureCard} from "./StructureCard";

const {sendMessage} = vi.hoisted(() => ({sendMessage: vi.fn()}));

vi.mock("../../../../privilegedAPIs/privilegedAPIs", () => ({polyfillRuntimeSendMessage: sendMessage}));

const INSULIN: StructureData = {source: "pdb", id: "4INS", name: "Insulin"};

const loaded = (title?: string): StructureLoad => ({state: "loaded", file: {title, text: "data", format: "cif"}});

const makeViewer = () => {
    const viewer = {
        atoms: 5,
        addModel: () => ({selectedAtoms: () => Array(viewer.atoms).fill({})}),
        selectedAtoms: () => [],
        setStyle: vi.fn(),
        addStyle: vi.fn(),
        setView: vi.fn(),
        zoomTo: vi.fn(() => viewer),
        zoom: vi.fn(),
        render: vi.fn(),
        getView: () => [1, 2, 3],
        pngURI: () => "data:image/png;base64,AAAA",
        getRenderer: () => ({getContext: () => null}),
        getCanvas: () => null,
        destroy: vi.fn(),
    };

    return viewer;
};

let viewer = makeViewer();

const createViewer = vi.fn(() => viewer);

let scroll: (isNear: boolean) => void = () => {};

const answerWith = (load: StructureLoad | undefined) => {
    sendMessage.mockImplementation(async ({type}: {type: string}) => {
        if (type === MESSAGE_TYPES.FETCH_STRUCTURE) return load;

        vi.stubGlobal("$3Dmol", {createViewer});

        return {success: true};
    });
};

const show = async (structure: StructureData, openLarge = vi.fn<(card: ReactElement) => void>()) => {
    const shown = render(<OpenLargeContext.Provider value={openLarge}><StructureCard structure={structure} /></OpenLargeContext.Provider>);

    await act(async () => {});

    return {...shown, openLarge};
};

describe("a structure card", () => {
    beforeEach(() => {
        vi.unstubAllGlobals();
        sendMessage.mockReset();
        viewer = makeViewer();
        vi.stubGlobal("IntersectionObserver", class {
            observe = vi.fn();
            disconnect = vi.fn();

            constructor (onChange: (entries: {isIntersecting: boolean}[]) => void) {
                scroll = (isIntersecting) => onChange([{isIntersecting}]);
            }
        });
    });

    it("is drawn in view, and leaves its picture out of view", async () => {
        answerWith(loaded("PIG INSULIN"));

        const {container} = await show(INSULIN);

        expect(screen.getByText("PIG INSULIN")).toBeInTheDocument();
        expect(screen.getByRole("link", {name: "PDB"})).toHaveAttribute("href", "https://www.rcsb.org/structure/4INS");
        expect(viewer.render, "not before it's in view").not.toHaveBeenCalled();

        await act(async () => scroll(true));
        expect(viewer.zoomTo).toHaveBeenCalledOnce();
        fireEvent.click(screen.getByRole("button", {name: "Zoom in"}));
        expect(viewer.zoom).toHaveBeenLastCalledWith(1.25, 150);

        await act(async () => scroll(false));
        expect(viewer.destroy).toHaveBeenCalledOnce();
        expect(container.querySelector("img")).toHaveAttribute("src", "data:image/png;base64,AAAA");

        await act(async () => scroll(true));
        expect(viewer.setView, "as it was left").toHaveBeenLastCalledWith([1, 2, 3]);
        expect(container.querySelector("img")).toBeNull();
    });

    it("opens large at its angle, without another download", async () => {
        answerWith(loaded());

        const {openLarge, unmount} = await show({source: "pdb", id: "1CRN"});

        await act(async () => scroll(true));
        fireEvent.click(screen.getByRole("button", {name: "Open large"}));
        unmount();
        sendMessage.mockClear();
        viewer = makeViewer();
        render(openLarge.mock.calls[0][0]);
        await act(async () => scroll(true));
        expect(viewer.setView).toHaveBeenCalledWith([1, 2, 3]);
        expect(sendMessage).not.toHaveBeenCalledWith(expect.objectContaining({type: MESSAGE_TYPES.FETCH_STRUCTURE}));
        expect(screen.queryByRole("button", {name: "Open large"})).not.toBeInTheDocument();
    });

    it.each<[string, StructureLoad | undefined, RegExp]>([
        ["2ABC", {state: "missing"}, /PDB has no structure with the ID 2ABC/],
        ["3ABC", {state: "tooLarge"}, /too large to draw here/],
        ["4ABC", {state: "failed", reason: "HTTP 503"}, /couldn't be downloaded from PDB: HTTP 503/],
        ["5ABC", undefined, /background script didn't answer/],
    ])("says why %s isn't shown", async (id, load, text) => {
        answerWith(load);
        await show({source: "pdb", id, name: "Something"});
        expect(screen.getByRole("note")).toHaveTextContent(text);
        expect(screen.getByText("Something")).toBeInTheDocument();
        expect(screen.queryByRole("button", {name: "Open large"})).not.toBeInTheDocument();
    });

    it("says when a file can't be drawn, or nothing can", async () => {
        viewer.atoms = 0;
        answerWith(loaded());

        const {unmount} = await show({source: "pdb", id: "6ABC"});

        await act(async () => scroll(true));
        expect(screen.getByRole("note")).toHaveTextContent("It can't be drawn here: the file has no atoms.");
        expect(viewer.destroy).toHaveBeenCalledOnce();
        unmount();

        createViewer.mockImplementationOnce(() => { throw "error creating viewer: Error creating WebGL context."; });
        await show({source: "pdb", id: "7ABC"});
        await act(async () => scroll(true));
        expect(screen.getByRole("note")).toHaveTextContent("It can't be drawn here: this browser offers no 3D graphics (WebGL) now.");
    });
});
