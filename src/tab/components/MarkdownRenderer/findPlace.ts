/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

// As on GitHub, whose READMEs link to their own headings: "Running the tests" is #running-the-tests.
const headingId = (text: string) => text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");

/** Where a "#…" link leads in a Markdown text drawn in `root`: a footnote, by its id, or a heading, by its words. */
export const findPlace = (root: Element, id: string): Element | undefined => [...root.querySelectorAll("[id], h1, h2, h3, h4, h5, h6")]
    .find((element) => element.id === id || (/^H\d$/.test(element.tagName) && headingId(element.textContent ?? "") === id));
