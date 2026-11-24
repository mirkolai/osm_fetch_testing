const SVG_NS = 'http://www.w3.org/2000/svg';
const RANGE = 100;
const CX = 150;
const CY = 140;
const R_OUTER = 120;
const R_INNER = 78;

const BANDS = [
    { from: 0, to: 20, color: '#d9534f', label: 'Molto bassa' },
    { from: 20, to: 40, color: '#f0ad4e', label: 'Bassa' },
    { from: 40, to: 60, color: '#e9d85a', label: 'Media' },
    { from: 60, to: 80, color: '#8cc16a', label: 'Alta' },
    { from: 80, to: 100, color: '#3f9b4f', label: 'Molto alta' },
];

const clamp01 = (value) => Math.max(0, Math.min(Number(value) || 0, 1));

const el = (name, attrs = {}) => {
    const node = document.createElementNS(SVG_NS, name);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
};

// Punteggio (0..100) -> angolo in radianti (da PI a 0, da sinistra a destra).
const toAngle = (percent) => Math.PI * (1 - Math.max(0, Math.min(percent, RANGE)) / RANGE);

const point = (radius, angle) => [CX + radius * Math.cos(angle), CY - radius * Math.sin(angle)];

function arcPath(fromPercent, toPercent) {
    const a1 = toAngle(fromPercent);
    const a2 = toAngle(toPercent);
    const [x1, y1] = point(R_OUTER, a1);
    const [x2, y2] = point(R_OUTER, a2);
    const [x3, y3] = point(R_INNER, a2);
    const [x4, y4] = point(R_INNER, a1);
    return `M ${x1} ${y1} A ${R_OUTER} ${R_OUTER} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${R_INNER} ${R_INNER} 0 0 0 ${x4} ${y4} Z`;
}

function buildText(content, x, y, { size = 12, weight = 400, color = '#333', anchor = 'middle' } = {}) {
    const text = el('text', {
        x,
        y,
        'text-anchor': anchor,
        'font-size': size,
        'font-weight': weight,
        fill: color,
    });
    text.textContent = content;
    return text;
}

/**
 * Usa lo stesso punteggio 0..1 del bar chart per l'accessibilità ai servizi.
 */
export function computeGaugeDifference(values, averages) {
    if (!values || !Number.isFinite(values.poi_accessibility)) {
        return null;
    }
    const streetIndex = clamp01(values.poi_accessibility);
    return {
        streetIndex,
        cityIndex: Number.isFinite(averages?.poi_accessibility)
            ? clamp01(averages.poi_accessibility)
            : null,
        percent: streetIndex * RANGE,
    };
}

export function renderGaugeChart(containerId, values, averages, { personalized = false } = {}) {
    const container = document.getElementById(containerId);
    if (!container) {
        return;
    }
    container.replaceChildren();

    const result = computeGaugeDifference(values, averages);
    if (!result) {
        container.style.display = 'none';
        return;
    }
    container.style.display = '';

    const percent = Math.round(result.percent);
    const band = BANDS.find((b) => result.percent >= b.from && result.percent < b.to)
        || (result.percent < 0 ? BANDS[0] : BANDS[BANDS.length - 1]);

    const title = document.createElement('div');
    title.className = 'gauge-title';
    title.textContent = personalized ? 'Accessibilità ai servizi selezionati' : 'Accessibilità ai servizi';

    const subtitle = document.createElement('div');
    subtitle.className = 'gauge-subtitle';
    subtitle.textContent = '';

    const svg = el('svg', {
        viewBox: '0 0 300 205',
        class: 'gauge-svg',
        role: 'img',
        'aria-label': `${title.textContent}: ${percent}%, ${band.label}`,
    });

    // Le fasce sono colorate solo fino alla lancetta; il resto resta grigio.
    BANDS.forEach((b) => {
        const track = el('path', { d: arcPath(b.from, b.to), fill: '#e5e7eb', stroke: '#fff', 'stroke-width': 2 });
        const tip = el('title');
        tip.textContent = b.label;
        track.appendChild(tip);
        svg.appendChild(track);

        const reachedTo = Math.min(b.to, result.percent);
        if (reachedTo > b.from) {
            svg.appendChild(el('path', { d: arcPath(b.from, reachedTo), fill: b.color, stroke: '#fff', 'stroke-width': 2 }));
        }
    });

    [0, 20, 40, 60, 80, 100].forEach((tick) => {
        const [x, y] = point(R_OUTER + 14, toAngle(tick));
        svg.appendChild(buildText(`${tick}%`, x, y + 4, { size: 11, color: '#666' }));
    });

    if (result.cityIndex !== null) {
        const [mx1, my1] = point(R_INNER - 4, toAngle(result.cityIndex * RANGE));
        const [mx2, my2] = point(R_OUTER + 4, toAngle(result.cityIndex * RANGE));
        svg.appendChild(el('line', { x1: mx1, y1: my1, x2: mx2, y2: my2, stroke: '#000', 'stroke-width': 3 }));
    }

    const needleAngle = toAngle(result.percent);
    const [nx, ny] = point(R_OUTER - 14, needleAngle);
    const needle = el('line', {
        x1: CX,
        y1: CY,
        x2: nx,
        y2: ny,
        stroke: '#333',
        'stroke-width': 4,
        'stroke-linecap': 'round',
    });
    svg.appendChild(needle);
    svg.appendChild(el('circle', { cx: CX, cy: CY, r: 9, fill: '#333' }));

    svg.appendChild(buildText(band.label, CX, CY + 36, { size: 22, weight: 700, color: band.color === '#e9d85a' ? '#8a7d1f' : band.color }));
    svg.appendChild(buildText(`${percent}%`, CX, CY + 52, { size: 12, color: '#555' }));
    const caption = document.createElement('div');
    caption.className = 'gauge-caption';


    const cityAverage = result.cityIndex;
    const scoreLabel = personalized
        ? 'Punteggio di accessibilità per i servizi selezionati'
        : 'Punteggio di accessibilità';

    if (cityAverage === null) {
        caption.textContent = `${scoreLabel}: ${percent}%.`;
    } else {
        const average = Math.round(cityAverage * 100);
        const diff = percent - average;
        const tolerance = 2;

        let verdict;

        if (Math.abs(diff) <= tolerance) {
            verdict = 'in linea con la media della città';
        } else if (diff < 0) {
            verdict = `inferiore alla media della città di ${Math.abs(diff)} punti`;
        } else {
            verdict = `superiore alla media della città di ${diff} punti`;
        }

        caption.textContent =
            `${scoreLabel} (${percent}%) ${verdict}. La tacca nera rappresenta la media della città (${average}%).`;
    }


    container.appendChild(title);
    container.appendChild(subtitle);
    container.appendChild(svg);
    container.appendChild(caption);
}
