/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

/** Without its scrollbars. On a page without a doctype, the root element would give the whole page's height. */
export const windowSize = () => {
    const {clientWidth: width, clientHeight: height} = document.scrollingElement ?? document.documentElement;

    return {width, height};
};
