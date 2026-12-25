/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {jsonBlock} from "../../../utils/agenticSignal";
import {ResultCard} from "../../../utils/types";
import {isRecord} from "../../../utils/readers";
import {readStructure, structureReference} from "../../../utils/structureData";
import {readChart} from "./chart/chartData";
import {readEarthquakes} from "./earthquake/earthquakeData";
import {earthquakeSummary} from "./earthquake/earthquakeText";

type CardKind = {
    canDraw: (data: unknown) => boolean;
    /** What the model reads in place of data that tells it little; none for data it can't draw. */
    inWords?: (data: unknown) => string | undefined;
    /** Told to the model of one that is drawn under its reply. */
    drawnNote: string;
};

// By the name a result gives them.
const KINDS: Record<string, CardKind> = {
    chart: {
        canDraw: (data) => readChart(data) !== undefined,
        drawnNote: "The user already sees these numbers as a chart, right under your reply. So write no list or table of them and no chart:"
            + " only say in a sentence or two what they show, naming the highest, the lowest or a turning point.",
    },
    structure: {
        canDraw: (data) => readStructure(data) !== undefined,
        inWords: (data) => {
            const structure = readStructure(data);

            return structure && `3D structure: ${structure.name ? `${structure.name}, ` : ""}${structureReference(structure)}`;
        },
        drawnNote: "The user already sees the 3D structure named here, drawn right under your reply. Answer from the rest of the result:"
            + " don't describe the picture, and don't offer to show one.",
    },
    earthquake: {
        canDraw: (data) => readEarthquakes(data) !== undefined,
        inWords: (data) => {
            const earthquakes = readEarthquakes(data);

            return earthquakes && earthquakeSummary(earthquakes);
        },
        drawnNote: "The user already sees these earthquakes on a map, right under your reply, with the strongest listed with their times and links."
            + " So answer in two or three sentences, without a list or a table of them, and don't offer a map.",
    },
};

const cardKind = ({card}: ResultCard) => KINDS[card.toLowerCase()];

/**
 * Whether a workflow marked this part of its result to be drawn: {"card": "chart", "data": …}. Other data with those keys, such as a
 * payment's {"card": "visa", "data": …}, stays data.
 */
const isResultCard = (value: unknown): value is ResultCard => (
    isRecord(value) && "data" in value && typeof value.card === "string" && Object.hasOwn(KINDS, value.card.toLowerCase())
);

/** The cards of a command's result: all of it, or items of the list it is; none deeper. */
export const cardsOf = (result: unknown): ResultCard[] => {
    if (isResultCard(result)) return [result];

    return Array.isArray(result) ? result.filter(isResultCard) : [];
};

const inWords = (card: ResultCard) => cardKind(card).inWords?.(card.data);

const cardText = (card: ResultCard) => inWords(card) ?? jsonBlock(card);

/** A list of texts and cards, such as an analysis with its chart, as one text, its cards last, since a cut takes the end; any other result as it is. */
export const readableResult = (result: unknown): unknown => {
    if (isResultCard(result)) return inWords(result) ?? result;

    if (!Array.isArray(result) || !result.some(isResultCard)) return result;

    const texts = result.filter((part): part is string => typeof part === "string");
    const cards = cardsOf(result);

    return texts.length + cards.length === result.length ? [...texts, ...cards.map(cardText)].join("\n\n") : result;
};

/** What the model is told of the cards drawn under its reply; empty when none can be. */
const drawnNotes = (cards: ResultCard[]) => (
    [...new Set(cards.filter((card) => cardKind(card).canDraw(card.data)).map((card) => cardKind(card).drawnNote))].join("\n")
);

/**
 * A command's result as its reply's model gets it: with a note of what is drawn right before the first card. There, small models follow
 * it; among the instructions, most replies listed every value again. Undefined when nothing is drawn.
 */
export const withDrawnNotes = (content: string, cards: ResultCard[] = []): string | undefined => {
    const notes = drawnNotes(cards);

    if (!notes) return undefined;

    // Its start is enough: the block's end can be cut.
    const at = content.indexOf(cardText(cards[0]).slice(0, 40));

    return at === -1 ? `${content}\n\n${notes}` : `${content.slice(0, at)}${notes}\n\n${content.slice(at)}`;
};
