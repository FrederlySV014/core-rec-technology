import { Head, Link, usePage } from '@inertiajs/react';
import { dashboard, login } from '@/routes';

const REC_WORDMARK_PATHS = [
    // R
    'M 0 14 H 17 A 12 13 0 0 1 29 27 V 46 C 29 53 25 58 20 60 L 29 94 H 21 L 12.5 61 H 7.5 V 94 H 0 Z M 7.5 23 H 15.5 A 6 6.5 0 0 1 21.5 29.5 V 45.5 A 6 6.5 0 0 1 15.5 52 H 7.5 Z',
    // E
    'M 34 14 H 60 V 23 H 41.5 V 49.5 H 57 V 58.5 H 41.5 V 85 H 60 V 94 H 34 Z',
    // C
    'M 94 42 H 86.5 V 31 A 7 8 0 0 0 72.5 31 V 77 A 7 8 0 0 0 86.5 77 V 66 H 94 V 78 A 14.5 16 0 0 1 65 78 V 30 A 14.5 16 0 0 1 94 30 V 42 Z',
    // T
    'M 109 14 H 137 V 23 H 126.75 V 94 H 119.25 V 23 H 109 Z',
    // E
    'M 142 14 H 168 V 23 H 149.5 V 49.5 H 165 V 58.5 H 149.5 V 85 H 168 V 94 H 142 Z',
    // C
    'M 202 42 H 194.5 V 31 A 7 8 0 0 0 180.5 31 V 77 A 7 8 0 0 0 194.5 77 V 66 H 202 V 78 A 14.5 16 0 0 1 173 78 V 30 A 14.5 16 0 0 1 202 30 V 42 Z',
    // H
    'M 207 14 H 214.5 V 49.5 H 228.5 V 14 H 236 V 94 H 228.5 V 58.5 H 214.5 V 94 H 207 Z',
    // N
    'M 241 14 H 248.5 L 262.5 64 V 14 H 270 V 94 H 262.5 L 248.5 44 V 94 H 241 Z',
    // O
    'M 275 30 A 15 16 0 0 1 305 30 V 78 A 15 16 0 0 1 275 78 V 30 Z M 282.5 31 A 7.5 8 0 0 1 297.5 31 V 77 A 7.5 8 0 0 1 282.5 77 V 31 Z',
    // L
    'M 310 14 H 317.5 V 85 H 335 V 94 H 310 Z',
    // O
    'M 340 30 A 15 16 0 0 1 370 30 V 78 A 15 16 0 0 1 340 78 V 30 Z M 347.5 31 A 7.5 8 0 0 1 362.5 31 V 77 A 7.5 8 0 0 1 347.5 77 V 31 Z',
    // G
    'M 405 39 H 397.5 V 31 A 7.5 8 0 0 0 382.5 31 V 77 A 7.5 8 0 0 0 397.5 77 V 60.5 H 390 V 52 H 405 V 78 A 15 16 0 0 1 375 78 V 30 A 15 16 0 0 1 405 30 V 39 Z',
    // Y
    'M 410 14 H 417.75 L 424 44 L 430.25 14 H 438 L 427.75 56 V 94 H 420.25 V 56 Z',
] as const;

const RT_PATHS = [
    // R
    'M 2 2 H 92 C 138 2 166 35 166 87 C 166 124 148 153 121 165 L 168 319 H 102 L 64 179 H 60 V 319 H 2 Z M 60 57 H 84 A 28 33 0 0 1 84 123 H 60 Z',
    // T
    'M 186 2 H 336 V 60 H 290 V 319 H 232 V 60 H 186 Z',
] as const;

const RT_LAYERS = [
    {
        id: 'rt-1',
        dx: 0,
        className:
            'text-[#1B1B18] opacity-100 mix-blend-darken transition-all delay-300 duration-750 dark:text-black dark:mix-blend-normal starting:opacity-0',
    },
    {
        id: 'rt-2',
        dx: 26,
        className:
            'text-[#BFDBFE] opacity-100 transition-all delay-400 duration-750 dark:text-[#0A1F4B] starting:opacity-0 motion-safe:starting:-translate-x-[26px]',
    },
    {
        id: 'rt-3',
        dx: 51,
        className:
            'text-[#06B6D4] opacity-100 mix-blend-color transition-all delay-400 duration-750 dark:text-[#002B45] dark:mix-blend-hard-light starting:opacity-0 motion-safe:starting:-translate-x-[51px]',
    },
    {
        id: 'rt-4',
        dx: 78,
        className:
            'text-[#93C5FD] opacity-100 mix-blend-multiply transition-all delay-400 duration-750 dark:text-[#0F3D75] dark:mix-blend-normal starting:opacity-0 motion-safe:starting:-translate-x-[78px]',
    },
    {
        id: 'rt-5',
        dx: 102,
        className:
            'text-[#BFDBFE] opacity-100 mix-blend-hard-light transition-all delay-400 duration-750 dark:text-[#0A1F4B] starting:opacity-0 motion-safe:starting:-translate-x-[102px]',
    },
] as const;

const CIRCUIT_PATHS = [
    'M 44 0 V 4 L 54 14 H 126',
    'M 156 0 V 6 L 168 18 H 236 L 250 32 H 294',
    'M 236 18 L 246 8 H 286',
    'M 304 0 V 8 L 316 20 H 368',
    'M 0 28 H 92 L 116 52 H 214 L 234 72 H 296',
    'M 158 52 L 176 34 H 218',
    'M 0 46 H 74 L 106 78 H 184 L 210 104 H 264',
    'M 184 78 L 198 64 H 234',
    'M 0 64 H 58 L 94 100 H 158 L 186 128 H 232',
    'M 158 100 L 170 88 H 196',
    'M 0 82 H 44 L 84 122 H 138 L 166 150 H 204',
    'M 0 100 H 34 L 74 140 H 116 L 146 170 H 184',
    'M 116 140 L 128 128 H 146',
    'M 0 120 H 26 L 66 160 H 98 L 130 192 H 164',
    'M 0 142 H 20 L 54 176 V 208 L 86 240 H 134',
    'M 54 176 H 82 L 112 206 H 144',
    'M 0 168 H 14 L 38 192 V 236 L 68 266 H 108',
    'M 38 236 L 56 218 H 76',
    'M 0 198 H 10 L 24 212 V 264 L 48 288 H 78',
    'M 0 232 H 8 L 16 240 V 292 L 32 308 H 52',
] as const;

const CIRCUIT_NODES: ReadonlyArray<{
    cx: number;
    cy: number;
    accent?: boolean;
}> = [
    { cx: 126, cy: 14 },
    { cx: 294, cy: 32 },
    { cx: 286, cy: 8 },
    { cx: 368, cy: 20 },
    { cx: 296, cy: 72, accent: true },
    { cx: 218, cy: 34 },
    { cx: 264, cy: 104 },
    { cx: 234, cy: 64, accent: true },
    { cx: 232, cy: 128 },
    { cx: 196, cy: 88 },
    { cx: 204, cy: 150, accent: true },
    { cx: 184, cy: 170 },
    { cx: 146, cy: 128 },
    { cx: 164, cy: 192 },
    { cx: 134, cy: 240, accent: true },
    { cx: 144, cy: 206 },
    { cx: 108, cy: 266 },
    { cx: 76, cy: 218 },
    { cx: 78, cy: 288 },
    { cx: 52, cy: 308 },
    { cx: 236, cy: 18, accent: true },
    { cx: 116, cy: 52, accent: true },
    { cx: 184, cy: 78, accent: true },
    { cx: 158, cy: 100, accent: true },
    { cx: 116, cy: 140, accent: true },
    { cx: 54, cy: 176, accent: true },
];

const CIRCUIT_LAYERS = [
    {
        id: 'circuit-1',
        dx: 0,
        dy: 0,
        className:
            'text-[#1E3A8A]/70 opacity-100 transition-all delay-300 duration-750 dark:text-[#38BDF8]/60 starting:opacity-0',
    },
    {
        id: 'circuit-2',
        dx: 8,
        dy: 6,
        className:
            'text-[#93C5FD]/80 opacity-100 mix-blend-multiply transition-all delay-400 duration-750 dark:text-[#1D4ED8]/55 dark:mix-blend-screen starting:opacity-0 motion-safe:starting:-translate-x-[8px]',
    },
    {
        id: 'circuit-3',
        dx: 16,
        dy: 12,
        className:
            'text-[#06B6D4]/75 opacity-100 mix-blend-color transition-all delay-500 duration-750 dark:text-[#06B6D4]/45 dark:mix-blend-hard-light starting:opacity-0 motion-safe:starting:-translate-x-[16px]',
    },
] as const;

function CircuitCorner({
    position,
}: {
    position: 'top-left' | 'bottom-right';
}) {
    return (
        <div
            aria-hidden="true"
            className={`pointer-events-none absolute w-[240px] opacity-45 select-none sm:w-[320px] lg:w-[440px] lg:opacity-85 ${
                position === 'top-left'
                    ? 'top-0 left-0'
                    : 'right-0 bottom-0 rotate-180'
            }`}
            style={{
                maskImage:
                    'radial-gradient(ellipse at 0% 0%, black 42%, transparent 86%)',
                WebkitMaskImage:
                    'radial-gradient(ellipse at 0% 0%, black 42%, transparent 86%)',
            }}
        >
            <svg
                viewBox="0 0 420 340"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="h-auto w-full [--circuit-node-fill:#FDFDFC] dark:[--circuit-node-fill:#0a0a0a]"
            >
                {[...CIRCUIT_LAYERS].reverse().map((layer) => (
                    <g key={layer.id} className={layer.className}>
                        <g transform={`translate(${layer.dx}, ${layer.dy})`}>
                            {CIRCUIT_PATHS.map((d, index) => (
                                <path
                                    key={index}
                                    d={d}
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            ))}
                            {CIRCUIT_NODES.map((node, index) => (
                                <circle
                                    key={index}
                                    cx={node.cx}
                                    cy={node.cy}
                                    r={node.accent ? 4.8 : 3.8}
                                    fill="var(--circuit-node-fill)"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    className={
                                        layer.id === 'circuit-1' && node.accent
                                            ? 'stroke-[#06B6D4] dark:stroke-[#38BDF8]'
                                            : undefined
                                    }
                                />
                            ))}
                        </g>
                    </g>
                ))}
            </svg>
        </div>
    );
}

export default function Welcome() {
    const { auth } = usePage().props;

    return (
        <>
            <Head title="Inicio" />
            <div className="relative flex min-h-screen flex-col items-center overflow-hidden bg-[#FDFDFC] p-6 text-[#1b1b18] lg:justify-center lg:p-8 dark:bg-[#0a0a0a]">
                <CircuitCorner position="top-left" />
                <CircuitCorner position="bottom-right" />
                <div className="relative z-10 flex w-full items-center justify-center opacity-100 transition-opacity duration-750 lg:grow starting:opacity-0">
                    <main className="flex w-full max-w-[335px] flex-col-reverse lg:max-w-4xl lg:flex-row">
                        <div className="flex-1 rounded-br-lg rounded-bl-lg bg-white p-6 pb-12 text-[13px] leading-[20px] shadow-[inset_0px_0px_0px_1px_rgba(26,26,0,0.16)] lg:rounded-tl-lg lg:rounded-br-none lg:p-20 dark:bg-[#161615] dark:text-[#EDEDEC] dark:shadow-[inset_0px_0px_0px_1px_#fffaed2d]">
                            <h1 className="mb-1 font-medium">
                                Sistema de Gestión Multiempresarial
                            </h1>
                            <p className="mb-2 text-[#706f6c] dark:text-[#A1A09A]">
                                Plataforma central de REC Technology para tus
                                operaciones.
                                <br />
                                Controla catálogo, inventario, compras, ventas y
                                facturación desde un solo lugar.
                            </p>
                            <ul className="mb-4 flex flex-col lg:mb-6">
                                <li className="relative flex items-center gap-4 py-2 before:absolute before:top-1/2 before:bottom-0 before:left-[0.4rem] before:border-l before:border-[#e3e3e0] dark:before:border-[#3E3E3A]">
                                    <span className="relative bg-white py-1 dark:bg-[#161615]">
                                        <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[#e3e3e0] bg-[#FDFDFC] shadow-[0px_0px_1px_0px_rgba(0,0,0,0.03),0px_1px_2px_0px_rgba(0,0,0,0.06)] dark:border-[#3E3E3A] dark:bg-[#161615]">
                                            <span className="h-1.5 w-1.5 rounded-full bg-[#dbdbd7] dark:bg-[#3E3E3A]" />
                                        </span>
                                    </span>
                                    <span>
                                        Conoce más en el sitio informativo de
                                        <a
                                            href="https://rectechnology.com"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="ml-1 inline-flex items-center space-x-1 font-medium text-[#2563EB] underline underline-offset-4 dark:text-[#60A5FA]"
                                        >
                                            <span>REC Technology</span>
                                            <svg
                                                width={10}
                                                height={11}
                                                viewBox="0 0 10 11"
                                                fill="none"
                                                xmlns="http://www.w3.org/2000/svg"
                                                className="h-2.5 w-2.5"
                                            >
                                                <path
                                                    d="M7.70833 6.95834V2.79167H3.54167M2.5 8L7.5 3.00001"
                                                    stroke="currentColor"
                                                    strokeLinecap="square"
                                                />
                                            </svg>
                                        </a>
                                    </span>
                                </li>
                                <li className="relative flex items-center gap-4 py-2 before:absolute before:top-0 before:bottom-1/2 before:left-[0.4rem] before:border-l before:border-[#e3e3e0] dark:before:border-[#3E3E3A]">
                                    <span className="relative bg-white py-1 dark:bg-[#161615]">
                                        <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[#e3e3e0] bg-[#FDFDFC] shadow-[0px_0px_1px_0px_rgba(0,0,0,0.03),0px_1px_2px_0px_rgba(0,0,0,0.06)] dark:border-[#3E3E3A] dark:bg-[#161615]">
                                            <span className="h-1.5 w-1.5 rounded-full bg-[#dbdbd7] dark:bg-[#3E3E3A]" />
                                        </span>
                                    </span>
                                    <span>
                                        Operación independiente por empresa con
                                        sedes, roles y facturación electrónica.
                                    </span>
                                </li>
                            </ul>
                            <ul className="flex gap-3 text-sm leading-normal">
                                <li>
                                    <Link
                                        href={auth.user ? dashboard() : login()}
                                        className="inline-block rounded-sm border border-black bg-[#1b1b18] px-5 py-1.5 text-sm leading-normal text-white hover:border-black hover:bg-black dark:border-[#eeeeec] dark:bg-[#eeeeec] dark:text-[#1C1C1A] dark:hover:border-white dark:hover:bg-white"
                                    >
                                        {auth.user
                                            ? 'Ir al panel'
                                            : 'Ingresar al sistema'}
                                    </Link>
                                </li>
                            </ul>
                        </div>
                        <div className="relative -mb-px flex aspect-[335/364] w-full shrink-0 flex-col overflow-hidden rounded-t-lg bg-[#EFF6FF] lg:mb-0 lg:-ml-px lg:aspect-auto lg:w-[438px] lg:rounded-t-none lg:rounded-r-lg dark:bg-[#020B1D]">
                            {/* REC Technology Logo */}
                            <svg
                                className="block w-full max-w-none shrink-0 translate-y-0 text-[#2563EB] opacity-100 transition-all duration-750 dark:text-[#3B82F6] starting:opacity-0 motion-safe:starting:translate-y-6"
                                viewBox="0 0 438 104"
                                fill="none"
                                xmlns="http://www.w3.org/2000/svg"
                                role="img"
                                aria-label="REC Technology"
                            >
                                <g transform="translate(0, -8) scale(1, 1.15)">
                                    {REC_WORDMARK_PATHS.map((d, index) => (
                                        <path
                                            key={index}
                                            d={d}
                                            fill="currentColor"
                                            fillRule="evenodd"
                                        />
                                    ))}
                                </g>
                            </svg>

                            {/* RT */}
                            <svg
                                className="relative block min-h-0 w-full flex-1 [--stroke-color:#1B1B18] dark:[--stroke-color:#38BDF8]"
                                viewBox="0 0 440 315"
                                preserveAspectRatio="none"
                                fill="none"
                                xmlns="http://www.w3.org/2000/svg"
                                aria-hidden="true"
                            >
                                {RT_LAYERS.map((layer) => (
                                    <g
                                        key={layer.id}
                                        className={layer.className}
                                    >
                                        <mask
                                            id={`${layer.id}-mask`}
                                            maskUnits="userSpaceOnUse"
                                            x="0"
                                            y="0"
                                            width="440"
                                            height="320"
                                            fill="black"
                                        >
                                            <rect
                                                fill="white"
                                                x="0"
                                                y="0"
                                                width="440"
                                                height="320"
                                            />
                                            <g
                                                transform={`translate(${layer.dx}, 0)`}
                                            >
                                                {RT_PATHS.map((d, index) => (
                                                    <path
                                                        key={index}
                                                        d={d}
                                                        fillRule="evenodd"
                                                    />
                                                ))}
                                            </g>
                                        </mask>
                                        <g
                                            transform={`translate(${layer.dx}, 0)`}
                                        >
                                            {RT_PATHS.map((d, index) => (
                                                <path
                                                    key={index}
                                                    d={d}
                                                    fill="currentColor"
                                                    fillRule="evenodd"
                                                />
                                            ))}
                                        </g>
                                        <g mask={`url(#${layer.id}-mask)`}>
                                            <g
                                                transform={`translate(${layer.dx}, 0)`}
                                            >
                                                {RT_PATHS.map((d, index) => (
                                                    <path
                                                        key={index}
                                                        d={d}
                                                        stroke="var(--stroke-color)"
                                                        strokeWidth="2.4"
                                                        fillRule="evenodd"
                                                    />
                                                ))}
                                            </g>
                                        </g>
                                    </g>
                                ))}
                            </svg>
                            <div className="absolute inset-0 rounded-t-lg shadow-[inset_0px_0px_0px_1px_rgba(26,26,0,0.16)] lg:rounded-t-none lg:rounded-r-lg dark:shadow-[inset_0px_0px_0px_1px_#fffaed2d]"></div>
                        </div>
                    </main>
                </div>
            </div>
        </>
    );
}
