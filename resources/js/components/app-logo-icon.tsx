import type { SVGAttributes } from 'react';

export default function AppLogoIcon(props: SVGAttributes<SVGElement>) {
    return (
        <svg {...props} viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">
            <path d="M 5.5 4 H 21.5 A 11 11 0 0 1 27 24.53 L 34.5 36 H 27.3 L 20.8 26 H 11.5 V 36 H 5.5 V 20 H 21.5 A 5 5 0 0 0 21.5 10 H 5.5 V 4 Z" />
            <circle cx="8.5" cy="15" r="2.9" />
        </svg>
    );
}
