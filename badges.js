export const SYSTEM_BOT_UID = 'N7AdZLV0p8Yddf6nsqTaRtwuZu53';

export const EGG_VERIFIED_SVG = `
<svg class="egg-verified-badge" viewBox="0 0 183.65422 213.55143" aria-label="Подтверждённый аккаунт" title="Подтверждённый аккаунт">
    <defs>
        <linearGradient x1="320.00001" y1="81.76634" x2="320.00001" y2="278.23366" gradientUnits="userSpaceOnUse" id="egg-badge-grad">
            <stop offset="0" stop-color="#ffffff" stop-opacity="0.70588"/>
            <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
        </linearGradient>
    </defs>
    <g transform="translate(-228.17289,-73.22429)">
        <g stroke="none" stroke-width="0" stroke-miterlimit="10">
            <g>
                <path d="M411.82711,205.0923c0,58.9706 -40.04462,81.68342 -90.75934,81.68342c-50.71472,0 -92.89488,-22.71284 -92.89488,-81.68342c0,-58.97059 42.18016,-131.86801 92.89488,-131.86801c50.71472,0 90.75934,72.89742 90.75934,131.86801z" fill="#5d7ae8"/>
                <path d="M404.48094,203.08492c0,54.25295 -36.84105,75.14874 -83.49858,75.14874c-46.65754,0 -85.46328,-20.8958 -85.46328,-75.14874c0,-54.25295 38.80574,-121.31859 85.46328,-121.31859c46.65754,0 83.49858,67.06565 83.49858,121.31859z" fill="url(#egg-badge-grad)"/>
            </g>
            <path d="M270.46364,192.35574l15.05461,-17.00492l20.28426,18.06101l47.50567,-62.41183l16.22818,16.50149l-62.7693,81.49851z" fill="#ffffff"/>
        </g>
    </g>
</svg>
`;

export function isVerifiedUser(userData) {
    if (!userData) return false;
    return Boolean(userData.verified) || userData.uid === SYSTEM_BOT_UID;
}

export function getVerifiedBadgeHtml(userData) {
    return isVerifiedUser(userData) ? EGG_VERIFIED_SVG : '';
}
