import React, {ComponentType, useContext, useEffect, FC} from "react";
import {ShadowContext} from "../contexts/ShadowContext";

// Once per stylesheet and shadow root: one per mount piled up, a new set each time a chat box was restored.
const injected = new WeakMap<ShadowRoot, Set<string>>();

export function withShadowStyles<P extends object> (
    WrappedComponent: ComponentType<P>,
    styles: string
): FC<P> {
    return function WithShadowStyles (props: P) {
        const shadowRoot = useContext(ShadowContext);

        useEffect(() => {
            if (!shadowRoot) return;

            const sheets = injected.get(shadowRoot) ?? new Set<string>();

            injected.set(shadowRoot, sheets);

            if (sheets.has(styles)) return;

            sheets.add(styles);

            const styleSheet = document.createElement("style");

            styleSheet.textContent = styles;
            shadowRoot.appendChild(styleSheet);
        }, [shadowRoot]);

        return <WrappedComponent {...props} />;
    };
}
