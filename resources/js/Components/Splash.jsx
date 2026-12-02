
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import '../../css/splash.css';
import psb from '../images/PSB.png';

const MIN_MS = 2400;
const HOLD_MS = 300;
const EXIT_MS = 1000;

export default function Splash() {
    // Show again in a new browser session
    const [done, setDone] = useState(() => {
        return sessionStorage.getItem('psb-splash-shown') === 'true';
    });

    const rootRef = useRef(null);
    const logoRef = useRef(null);

    useLayoutEffect(() => {
        if (done) return;

        document.documentElement.classList.add('splash-active');

        return () => {
            document.documentElement.classList.remove('splash-active');
        };
    }, [done]);

    useEffect(() => {
        if (done) return;

        let cancelled = false;

        const wait = (ms) =>
            new Promise((resolve) => setTimeout(resolve, ms));

        const pageLoaded = new Promise((resolve) => {
            if (document.readyState === 'complete') {
                resolve();
            } else {
                window.addEventListener('load', resolve, { once: true });
            }
        });

        (async () => {
            await Promise.all([
                pageLoaded,
                wait(MIN_MS),
                document.fonts?.ready,
                logoRef.current?.decode?.().catch(() => {}),
            ]);

            if (cancelled) return;

            const root = rootRef.current;
            if (!root) return;

            root.classList.add('is-leaving');

            await wait(HOLD_MS);
            if (cancelled) return;

            const reduce = window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches;

            const exit = root.animate(
                reduce
                    ? [{ opacity: 1 }, { opacity: 0 }]
                    : [
                        {
                            transform: 'translateY(0)',
                            borderRadius: '0px 0px 0 0',
                        },
                        {
                            transform: 'translateY(100%)',
                            borderRadius: '48px 48px 0 0',
                        },
                    ],
                {
                    duration: reduce ? 400 : EXIT_MS,
                    easing: 'cubic-bezier(0.76, 0, 0.24, 1)',
                    fill: 'forwards',
                }
            );

            await exit.finished;

            if (!cancelled) {
                sessionStorage.setItem('psb-splash-shown', 'true');
                setDone(true);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [done]);

    if (done) return null;

    return (
        <div
            ref={rootRef}
            className="splash"
            role="status"
            aria-label="Loading"
            style={{ '--load': `${MIN_MS}ms` }}
        >
            <div className="splash-center">
                <img
                    ref={logoRef}
                    className="splash-logo"
                    src={psb}
                    alt=""
                />

                <div className="splash-bar" aria-hidden="true">
                    <span />
                </div>
            </div>
        </div>
    );
}
