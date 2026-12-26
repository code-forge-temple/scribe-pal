/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {RefObject, useEffect, useState} from "react";
import {PLAY_MS} from "./quakeTimes";

/** Waiting to be seen, its quakes hidden; playing; or over: the map as it stays. */
export type Stage = "waiting" | "playing" | "over";

// Minimizing the chat box takes its cards off the page, but the chat keeps their results.
const played = new WeakSet<object>();

const SEEN_SHARE = 0.5;

// In small steps: of a map much higher than the chat, only a small part can ever be in view.
const STEPS = Array.from({length: 51}, (_, index) => index / 100);

/** Half of it is in view, or it fills half of the view. */
const isSeen = ({intersectionRatio, intersectionRect, rootBounds}: IntersectionObserverEntry) => (
    intersectionRatio >= SEEN_SHARE || (rootBounds !== null && intersectionRect.height >= rootBounds.height * SEEN_SHARE)
);

type Play = {
    /** The result it plays for, once. */
    result?: object;
    /** Plays each time it's drawn. */
    isLarge: boolean;
    hasQuakes: boolean;
};

const willPlay = ({result, isLarge, hasQuakes}: Play) => {
    const isNews = result !== undefined && !played.has(result);

    return hasQuakes && (isLarge || isNews) && !matchMedia("(prefers-reduced-motion: reduce)").matches;
};

/** Where the animation of the quakes on a map is: it starts once the map is seen. */
export const useQuakePlay = (mapRef: RefObject<HTMLElement | null>, play: Play): Stage => {
    const [stage, setStage] = useState<Stage>(() => (willPlay(play) ? "waiting" : "over"));
    const {result} = play;

    useEffect(() => {
        const map = mapRef.current;

        if (stage !== "waiting" || !map) return;

        const inView = new IntersectionObserver((entries) => {
            const latest = entries.at(-1);

            if (!latest || !isSeen(latest)) return;

            if (result) played.add(result);

            setStage("playing");
        }, {root: map.closest(".chat-log"), threshold: STEPS});

        inView.observe(map);

        return () => inView.disconnect();
    }, [mapRef, stage, result]);

    useEffect(() => {
        if (stage !== "playing") return;

        const timer = setTimeout(() => setStage("over"), PLAY_MS);

        return () => clearTimeout(timer);
    }, [stage]);

    return stage;
};
