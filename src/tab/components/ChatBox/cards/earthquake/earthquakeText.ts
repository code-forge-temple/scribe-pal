/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {EarthquakeData, kmAway, Quake, SearchedPlace} from "./earthquakeData";

const CLOCK = new Intl.DateTimeFormat("en-GB", {weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23"});

const joined = (parts: (string | false | undefined)[], separator: string) => parts.filter(Boolean).join(separator);

/** In the user's time zone: "Fri 11 Dec, 17:53". */
export const timeText = (time: number) => CLOCK.format(time);

const MINUTE_MS = 60_000;

const agoText = (time: number, checkedAt: number) => {
    const minutes = Math.max(0, Math.floor((checkedAt - time) / MINUTE_MS));
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return "just now";

    if (hours < 1) return `${minutes} min ago`;

    return days < 1 ? `${hours} h ago` : `${days} ${days === 1 ? "day" : "days"} ago`;
};

const SMALL_WORDS = new Set(["of", "the", "and"]);

/** EMSC writes its regions in capitals: "NEAR EAST COAST OF HONSHU, JAPAN" is "Near East Coast of Honshu, Japan" here. */
export const regionText = ({region}: Quake) => (region === region.toUpperCase()
    ? region.toLowerCase().replace(/[a-z]+/g, (word, at: number) => (at && SMALL_WORDS.has(word) ? word : word[0].toUpperCase() + word.slice(1)))
    : region
);

export const magnitudeText = ({magnitude}: Quake) => `M${magnitude.toFixed(1)}`;

const kmText = (km: number) => `${Math.round(km).toLocaleString("en-US")} km`;

export const titleText = ({place}: EarthquakeData) => (place ? `Earthquakes near ${place.name}` : "Earthquakes worldwide");

const periodText = ({days}: EarthquakeData) => (days === 1 ? "past day" : `past ${days} days`);

const partOfText = ({partOf}: SearchedPlace) => (partOf ? `, which may not cover all of ${partOf}` : "");

export const aboutText = (data: EarthquakeData) => {
    const {place, minMagnitude} = data;

    return joined([place?.area, `M${minMagnitude}+`, periodText(data), place && `within ${kmText(place.radiusKm)}${partOfText(place)}`], " · ");
};

export const countText = ({quakes, isCapped}: EarthquakeData) => (isCapped
    ? `The ${quakes.length} strongest:`
    : `${quakes.length} ${quakes.length === 1 ? "quake" : "quakes"}:`
);

const scopeText = (data: EarthquakeData) => {
    const {place, minMagnitude} = data;
    const where = place ? `within ${kmText(place.radiusKm)} of ${joined([place.name, place.area], ", ")}` : "worldwide";

    return `of M${minMagnitude}+ ${where} in the ${periodText(data)}`;
};

export const noneText = (data: EarthquakeData) => `No earthquakes ${scopeText(data)}.`;

/** When it was, how deep, and how far from the place asked about. */
export const quakeDetails = ({place, checkedAt}: EarthquakeData, quake: Quake) => [
    timeText(quake.time),
    agoText(quake.time, checkedAt),
    // Above sea level, both sources give a small negative depth.
    ...(quake.depthKm === undefined ? [] : [`${kmText(Math.max(0, quake.depthKm))} deep`]),
    ...(place ? [`${kmText(kmAway(place, quake))} away`] : []),
];

export const SOURCES = {
    usgs: {name: "USGS", url: "https://earthquake.usgs.gov/earthquakes/"},
    emsc: {name: "EMSC", url: "https://www.emsc-csem.org/"},
};

const named = (quake: Quake) => `${magnitudeText(quake)} ${regionText(quake)}`;

const least = (quakes: Quake[], valueOf: (quake: Quake) => number): Quake | undefined => (
    quakes.reduce<Quake | undefined>((found, quake) => (found && valueOf(found) <= valueOf(quake) ? found : quake), undefined)
);

/** The strongest, the latest and the nearest quake, a line each; one line for a quake that is two of them. */
const pickedLines = (data: EarthquakeData) => {
    const {place, quakes, isCapped} = data;
    // A weaker one that was left out can be later or nearer.
    const among = isCapped ? ` of these ${quakes.length}` : "";
    const picks: [string, Quake | undefined][] = [
        ["strongest", quakes[0]],
        [`latest${among}`, least(quakes, ({time}) => -time)],
        [`nearest${among}`, place && least(quakes, (quake) => kmAway(place, quake))],
    ];
    const labels = new Map<Quake, string[]>();

    for (const [label, quake] of picks) {
        if (quake) labels.set(quake, [...(labels.get(quake) ?? []), label]);
    }

    return [...labels].map(([quake, names]) => `- The ${names.join(" and ")}: ${joined([named(quake), ...quakeDetails(data, quake)], ", ")}.`);
};

/** The user asked about a larger area: the model mustn't answer for all of it. */
const partLine = (place?: SearchedPlace) => (place?.partOf
    ? `Only this circle was searched${partOfText(place)}: to see another part of it, the user can name a city there.`
    : ""
);

const MOST_NAMED = 5;

/** The strongest of them, and how many more: a year's list would drown the rest. */
const someText = (quakes: Quake[], textOf: (quake: Quake) => string) => {
    const more = quakes.length - MOST_NAMED;

    return [...quakes.slice(0, MOST_NAMED).map(textOf), ...(more > 0 ? [`and ${more} more`] : [])].join("; ");
};

const warningLines = ({quakes}: EarthquakeData) => {
    const marked = someText(quakes.filter(({hasTsunamiInfo}) => hasTsunamiInfo), named);
    const alerted = someText(quakes.filter(({alert}) => alert && alert !== "green"), (quake) => `${quake.alert} for ${named(quake)}`);

    return [
        marked && `USGS marks ${marked} for tsunami information. That isn't a warning, nor a sign there was a tsunami: official warnings are at tsunami.gov.`,
        alerted && `USGS's PAGER alerts, its estimate of deaths and losses (green the least, then yellow, orange, red): ${alerted}.`,
    ];
};

/** What the model reads in place of the data, which can hold 500 quakes. */
export const earthquakeSummary = (data: EarthquakeData) => {
    const {source, quakes, isCapped, checkedAt, place} = data;
    const {name} = SOURCES[source];
    const count = `${isCapped ? "The " : ""}${quakes.length || "No"} ${isCapped ? "strongest " : ""}${quakes.length === 1 ? "earthquake" : "earthquakes"}`;
    const from = `from ${name}, checked ${timeText(checkedAt)}${isCapped ? `; ${name} has more` : ""}. Times are the user's local time.`;

    return joined([`${count} ${scopeText(data)}, ${from}`, partLine(place), ...pickedLines(data), ...warningLines(data)], "\n");
};
