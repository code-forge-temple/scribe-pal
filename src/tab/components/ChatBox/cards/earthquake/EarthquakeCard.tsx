/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useContext} from "react";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import {CardFoot, CardFrame, CardHeading, CardLegend, CardLink, CardNote} from "../CardFrame";
import {OpenLargeContext} from "../openLarge";
import styles from "./EarthquakeCard.scss?inline";
import {ageOf, agesShown, EarthquakeData, LISTED, Quake} from "./earthquakeData";
import {EarthquakeMap} from "./EarthquakeMap";
import {aboutText, countText, noneText, quakeDetails, regionText, SOURCES, timeText, titleText} from "./earthquakeText";

const LICENCE = {name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/"};

const QuakeRow = ({data, quake}: {data: EarthquakeData; quake: Quake}) => (
    <span className="quake-row" role="listitem">
        <span className="quake-magnitude" style={{background: ageOf(data, quake).color}}>{quake.magnitude.toFixed(1)}</span>
        <span>
            {quake.url ? <CardLink url={quake.url}>{regionText(quake)}</CardLink> : regionText(quake)}
            {quake.alert && (
                <span className={`quake-chip ${quake.alert}`} title="USGS's PAGER alert: its estimate of deaths and losses, green the least">PAGER {quake.alert}</span>
            )}
            {quake.hasTsunamiInfo && (
                <span className="quake-chip">
                    <CardLink url="https://www.tsunami.gov/" title="USGS marks a large quake at sea for tsunami information: it isn't a warning">Tsunami info</CardLink>
                </span>
            )}
            <span className="quake-details">{quakeDetails(data, quake).join(" · ")}</span>
        </span>
    </span>
);

type EarthquakeCardProps = {
    data: EarthquakeData;
    /** The result it came in, if that's new: the map plays its quakes, once for each result. */
    newResult?: object;
    isLarge?: boolean;
};

/** Recent earthquakes on a map, with the strongest listed. */
export const EarthquakeCard = withShadowStyles(({data, newResult, isLarge = false}: EarthquakeCardProps) => {
    const openLarge = useContext(OpenLargeContext);
    const {quakes, source, checkedAt} = data;

    return (
        <CardFrame className="earthquake-card" isLarge={isLarge} onEnlarge={() => openLarge(<EarthquakeCard data={data} isLarge={true} />)}>
            <CardHeading title={titleText(data)} about={aboutText(data)} />
            <EarthquakeMap data={data} newResult={newResult} isLarge={isLarge} />
            {quakes.length ? (
                <>
                    <CardLegend label={countText(data)} colors={agesShown(data)} />
                    <span className="quake-list" role="list" aria-label="The strongest">
                        {quakes.slice(0, LISTED).map((quake) => <QuakeRow key={quake.id} data={data} quake={quake} />)}
                    </span>
                </>
            ) : <CardNote>{noneText(data)}</CardNote>}
            <CardFoot hint={`Your local time, checked ${timeText(checkedAt)}`} credits={[SOURCES[source], ...(source === "emsc" ? [LICENCE] : [])]} />
        </CardFrame>
    );
}, styles);
