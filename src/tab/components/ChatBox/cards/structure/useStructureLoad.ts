/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {useEffect, useState} from "react";
import {MESSAGE_TYPES} from "../../../../../common/constants";
import {polyfillRuntimeSendMessage} from "../../../../privilegedAPIs/privilegedAPIs";
import {StructureData, StructureFile, StructureLoad, structureReference} from "../../../../utils/structureData";

const NO_ANSWER: StructureLoad = {state: "failed", reason: "the extension's background script didn't answer"};

// A card is drawn anew when its chat box opens again: its file is still here then, unless it's a large one.
const MAX_KEPT = 8;
const MAX_KEPT_CHARS = 2_000_000;
const kept = new Map<string, StructureLoad>();

const keep = (key: string, load: StructureLoad) => {
    // Downloaded again by the next card that shows it.
    if (load.state === "failed" || (load.state === "loaded" && load.file.text.length > MAX_KEPT_CHARS)) return;

    kept.set(key, load);

    const [oldest] = kept.keys();

    if (kept.size > MAX_KEPT) kept.delete(oldest);
};

const download = (structure: StructureData): Promise<StructureLoad> => (
    polyfillRuntimeSendMessage<StructureLoad | undefined>({type: MESSAGE_TYPES.FETCH_STRUCTURE, structure}).then((load) => load ?? NO_ANSWER, () => NO_ANSWER)
);

/** A structure's file, once it's downloaded; `known` by a card that has it already. */
export const useStructureLoad = (structure: StructureData, known?: StructureFile): StructureLoad | {state: "loading"} => {
    const key = structureReference(structure);
    const [load, setLoad] = useState<StructureLoad | {state: "loading"}>(() => (known ? {state: "loaded", file: known} : kept.get(key) ?? {state: "loading"}));
    const isLoading = load.state === "loading";

    useEffect(() => {
        if (!isLoading) return;

        let isGone = false;

        void download(structure).then((downloaded) => {
            keep(key, downloaded);

            if (!isGone) setLoad(downloaded);
        });

        return () => { isGone = true; };
    }, [structure, key, isLoading]);

    return load;
};
