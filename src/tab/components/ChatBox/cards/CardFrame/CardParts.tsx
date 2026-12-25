/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import React, {Fragment, ReactNode} from "react";

export const CardHeading = ({title, about}: {title: string; about: string}) => (
    <>
        <span className="card-title">{title}</span>
        <span className="card-about">{about}</span>
    </>
);

/** What the colors in the card's picture mean. */
export const CardLegend = ({label, colors}: {label: string; colors: {name: string; color: string}[]}) => (
    <span className="card-legend">
        {label}
        {colors.map(({name, color}) => <span key={name}><span className="card-color" style={{background: color}} />{name}</span>)}
    </span>
);

export type CardLinkTarget = {name: string; url: string};

export const CardLink = ({url, title, children}: {url: string; title?: string; children: ReactNode}) => (
    <a href={url} title={title} target="_blank" rel="noopener noreferrer">{children}</a>
);

/** The card's last line: a hint, and where its data is from, with the licence if it asks to be named. */
export const CardFoot = ({hint, credits}: {hint?: string; credits: CardLinkTarget[]}) => (
    <span className="card-foot">
        <span>{hint}</span>
        <span>From {credits.map(({name, url}, index) => <Fragment key={name}>{index > 0 && ", "}<CardLink url={url}>{name}</CardLink></Fragment>)}</span>
    </span>
);
