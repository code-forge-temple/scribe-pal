/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of scribe-pal project                           *
 *    Licensed under the GNU General Public License v3.0.               *
 *    See the LICENSE file in the project root for more information.    *
 ************************************************************************/

/** For data from elsewhere: a workflow's result, a server's answer. */
export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** The text, or undefined when it's empty or none. */
export const textOf = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);

/** `largest`: either side of 0. */
export const numberOf = (value: unknown, largest = Number.MAX_VALUE) => (typeof value === "number" && Math.abs(value) <= largest ? value : undefined);

type AllRead<T> = {[Key in keyof T]: Exclude<T[Key], undefined>};

/** The values; none of them when one couldn't be read. */
export const allRead = <T extends Record<string, unknown>>(values: T): AllRead<T> | undefined => (
    Object.values(values).includes(undefined) ? undefined : values as AllRead<T>
);

/** A web page's address: nothing else goes into a link. */
export const webPageOf = (value: unknown) => (typeof value === "string" && /^https:\/\/\S+$/.test(value) ? value : undefined);
