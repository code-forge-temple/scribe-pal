/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {useContext, useMemo} from "react";
import {withShadowStyles} from "../../../../utils/withShadowStyles";
import {CardFoot, CardFrame, CardHeading} from "../CardFrame";
import {OpenLargeContext} from "../openLarge";
import styles from "./FlightCard.scss?inline";
import type {Airport, FlightData} from "./flightData";
import {FlightMap} from "./FlightMap";
import {FlightState, flightState} from "./flightState";
import {detailText, figuresOf, footText, routeTimes, statusText} from "./flightText";

const CREDITS = [{name: "adsb.fi", url: "https://adsb.fi"}];

/** How much of the way it has flown, from 0 to 1; undefined when no receiver has heard it. */
const progressOf = (state: FlightState, to: Airport) => {
    switch (state.name) {
        case "inAir": return state.flownKm / (state.flownKm + state.leftKm);
        case "onGround": return Number(state.at === to);
        default: return state.name === "landed" ? 1 : undefined;
    }
};

const Route = ({data, state}: {data: FlightData; state: FlightState}) => {
    const {from, to} = data;
    const [departs, arrives] = routeTimes(data, state);
    const progress = progressOf(state, to);

    return (
        <span className="flight-times">
            <span><b>{from.code}</b> {departs}</span>
            <span className={`flight-progress${progress === undefined ? " unknown" : ""}`}>
                <span style={{width: `${(progress ?? 0) * 100}%`}} />
            </span>
            <span><b>{to.code}</b> {arrives}</span>
        </span>
    );
};

/** A flight on a map, with its status, its times, and its figures while it's in the air. */
export const FlightCard = withShadowStyles(({data, isLarge = false}: {data: FlightData; isLarge?: boolean}) => {
    const openLarge = useContext(OpenLargeContext);
    const state = useMemo(() => flightState(data), [data]);
    const {flight, airline, aircraft, from, to} = data;
    const detail = detailText(data, state);

    return (
        <CardFrame className="flight-card" isLarge={isLarge} onEnlarge={() => openLarge(<FlightCard data={data} isLarge={true} />)}>
            <CardHeading title={`${flight}, ${from.city} to ${to.city}`} about={[airline, aircraft].filter(Boolean).join(" · ")} />
            <FlightMap data={data} isLarge={isLarge} />
            <span className={`flight-status${state.name === "inAir" && state.lastSeenAt === undefined ? " heard" : ""}`}>{statusText(state)}</span>
            <Route data={data} state={state} />
            {state.name === "inAir" && (
                <span className="flight-figures">
                    {figuresOf(state).map(([name, value]) => <span key={name}><span className="flight-figure">{name}</span>{value}</span>)}
                </span>
            )}
            {detail && <span className="flight-detail">{detail}</span>}
            <CardFoot hint={footText(data)} credits={CREDITS} />
        </CardFrame>
    );
}, styles);
