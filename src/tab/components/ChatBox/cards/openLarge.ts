/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

import {createContext, ReactElement} from "react";

/** With its number among those opened: the dialog starts anew for each, also while another card is open. */
export type LargeCard = {card: ReactElement; opening: number};

/** Opens a card, in its large form, in the chat box's dialog. A context, or it would have to be handed down through every reply. */
export const OpenLargeContext = createContext<(card: ReactElement) => void>(() => undefined);
