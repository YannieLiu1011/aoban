/**
 * 澳伴的插画：全部是原创的 SVG 线描，风格取自葡式蓝白瓷砖（azulejo）和议事亭前地的波浪石子路。
 * 不依赖任何外部图片，离线也能显示。团队有自己拍的照片时，登记在 data/photos.json 即可替换封面。
 */
import photos from '@/data/photos.json';
import type { Place } from '@/lib/types';

const BLUE = '#1B4FA0';
const INK = '#14213D';

export type Glyph =
  | 'facade' | 'church' | 'temple' | 'fort' | 'street' | 'houses' | 'square' | 'mansion'
  | 'tower' | 'lighthouse' | 'museum' | 'harbour' | 'canal' | 'beach' | 'food' | 'suitcase';

const PLACE_GLYPH: Record<string, Glyph> = {
  'ruins-st-paul': 'facade',
  'st-dominic': 'church',
  'st-joseph-seminary': 'church',
  'penha-hill': 'church',
  'mount-fortress': 'fort',
  'na-tcha-temple': 'temple',
  'a-ma-temple': 'temple',
  'travessa-amor': 'street',
  'felicidade-street': 'street',
  'cunha-street': 'street',
  'lilau-square': 'square',
  'senado-square': 'square',
  'tap-seac': 'square',
  'lou-kau-mansion': 'mansion',
  'mandarins-house': 'mansion',
  'macau-tower': 'tower',
  'guia-lighthouse': 'lighthouse',
  'art-museum': 'museum',
  'fishermans-wharf': 'harbour',
  'taipa-houses': 'houses',
  'coloane-village': 'houses',
  venetian: 'canal',
  'hac-sa-beach': 'beach',
  'parisian-eiffel': 'tower',
  'wynn-palace': 'canal',
  'grand-lisboa': 'street',
  'giant-panda': 'beach',
  'margaret-egg-tart': 'food',
  'wong-chi-kei': 'food',
  'yee-shun': 'food',
  'cheong-kei': 'food',
  'chan-kwong-kei': 'food',
  'tai-lei-loi-kei': 'food',
  'mok-yi-kei': 'food',
  'lord-stows': 'food',
};

/** 每个片区一种瓷砖底色 */
const AREA_TINT: Record<Place['area'] | 'none', string> = {
  'peninsula-center': '#E8EFFA',
  'peninsula-south': '#EAF1F9',
  'peninsula-east': '#E6F0F7',
  taipa: '#E4F4EE',
  cotai: '#ECE8F7',
  coloane: '#E3F1F4',
  none: '#FBF3E2',
};

// ───────────────────────── 单个景点的线描 ─────────────────────────
function GlyphArt({ g }: { g: Glyph }) {
  const s = { fill: 'none', stroke: BLUE, strokeWidth: 2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  switch (g) {
    case 'facade': // 大三巴：层层叠起的石砌立面，三道拱门，前面是台阶
      return (
        <g {...s}>
          <path d="M62 92V54h76v38M70 54V38h60v16M80 38V26h40v12M80 26L100 10l20 16" />
          <path d="M74 92V74a6 6 0 0 1 12 0v18M94 92V70a6 6 0 0 1 12 0v22M114 92V74a6 6 0 0 1 12 0v18" />
          <path d="M84 50v-6a4 4 0 0 1 8 0v6M108 50v-6a4 4 0 0 1 8 0v6M96 34v-3a4 4 0 0 1 8 0v3" />
          <circle cx="100" cy="19" r="3" />
          <path d="M56 96h88M50 100h100" />
        </g>
      );
    case 'church': // 教堂：三角山花、圆窗、拱门
      return (
        <g {...s}>
          <path d="M66 92V46h68v46M62 46l38-22 38 22" />
          <circle cx="100" cy="40" r="5" />
          <path d="M92 92V74a8 8 0 0 1 16 0v18" />
          <path d="M74 60h8v10h-8zM118 60h8v10h-8z" />
          <path d="M66 56h68" />
          <path d="M100 24v-10M96 18h8" />
        </g>
      );
    case 'temple': // 庙宇：两层起翘的屋檐
      return (
        <g {...s}>
          <path d="M52 54q48-20 96 0M48 56l6-4M152 56l-6-4" />
          <path d="M70 38q30-14 60 0M66 40l6-3M134 40l-6-3" />
          <path d="M80 38V30h40v8" />
          <path d="M64 54v38M136 54v38M64 92h72" />
          <path d="M90 92V70h20v22M78 60v32M122 60v32" />
          <circle cx="100" cy="62" r="3" />
        </g>
      );
    case 'fort': // 炮台：城垛和古炮
      return (
        <g {...s}>
          <path d="M48 92V56h10v-8h10v8h12v-8h10v8h12v-8h10v8h12v-8h10v8h10v36" />
          <path d="M48 70h104" />
          <circle cx="86" cy="84" r="6" />
          <path d="M90 80l26-10 3 7-25 9" />
          <path d="M130 92V80h10v12" />
        </g>
      );
    case 'street': // 老街：一排带百叶窗的窄楼
      return (
        <g {...s}>
          <path d="M50 92V44h32v48M82 92V36h36v56M118 92V48h32v44" />
          <path d="M46 44h40M78 36h44M114 48h40" />
          <path d="M58 54h16v12H58zM66 54v12M90 46h20v12H90zM100 46v12M126 58h16v12h-16zM134 58v12" />
          <path d="M60 92V78h12v14M94 92V72h12v20M128 92V80h12v12" />
        </g>
      );
    case 'houses': // 葡式住宅：带廊柱的两栋小楼
      return (
        <g {...s}>
          <path d="M46 92V48h50v44M104 92V48h50v44M42 48l29-12 29 12M100 48l29-12 29 12" />
          <path d="M52 92V62M62 92V62M72 92V62M82 92V62M90 92V62M46 62h50" />
          <path d="M110 92V62M120 92V62M130 92V62M140 92V62M148 92V62M104 62h50" />
        </g>
      );
    case 'square': // 广场：喷水池和浑天仪
      return (
        <g {...s}>
          <path d="M70 92q30-10 60 0M76 92v-6h48v6" />
          <path d="M100 86V66" />
          <circle cx="100" cy="52" r="14" />
          <ellipse cx="100" cy="52" rx="14" ry="5" transform="rotate(-25 100 52)" />
          <path d="M100 38v28" />
          <path d="M40 92V52h20v40M140 92V48h20v44M44 60h12M44 70h12M144 56h12M144 66h12" />
        </g>
      );
    case 'mansion': // 中式大宅：马头墙和月洞门
      return (
        <g {...s}>
          <path d="M50 92V56h10v-8h10v-8h60v8h10v8h10v36" />
          <path d="M46 56h18M136 56h18M56 48h18M126 48h18M66 40h68" />
          <circle cx="100" cy="74" r="14" />
          <path d="M86 92h28M64 66h12v10H64zM124 66h12v10h-12z" />
        </g>
      );
    case 'tower': // 旅游塔
      return (
        <g {...s}>
          <path d="M100 6v20M96 26h8l2 66H94z" />
          <ellipse cx="100" cy="34" rx="16" ry="5" />
          <path d="M84 34v6q16 6 32 0v-6" />
          <path d="M80 92h40M84 92l6-10h20l6 10" />
          <path d="M40 92q10-10 22-6M160 92q-10-10-22-6" />
        </g>
      );
    case 'lighthouse': // 东望洋：山顶的灯塔和小教堂
      return (
        <g {...s}>
          <path d="M30 92q40-40 70-38t70 38" />
          <path d="M92 58l3-34h10l3 34" />
          <path d="M93 24h14M96 24v-6h8v6M100 18v-4" />
          <path d="M84 14l-10-4M116 14l10-4M84 20l-12 2M116 20l12 2" />
          <path d="M118 62V50h18v12M114 50l13-8 13 8" />
        </g>
      );
    case 'museum': // 博物馆：柱廊
      return (
        <g {...s}>
          <path d="M56 46l44-22 44 22zM56 46h88" />
          <path d="M64 50v36M80 50v36M96 50v36M112 50v36M128 50v36M140 50v36" />
          <path d="M54 86h92M50 92h100" />
        </g>
      );
    case 'harbour': // 码头：小船、灯塔、海浪
      return (
        <g {...s}>
          <path d="M60 76h56l-8 12H70z" />
          <path d="M88 76V40l20 30H88" />
          <path d="M138 80V50h8v30M136 50h12M140 44h4v6" />
          <path d="M40 94q8-5 16 0t16 0 16 0 16 0 16 0 16 0 16 0 16 0" />
        </g>
      );
    case 'canal': // 室内运河：拱廊和贡多拉
      return (
        <g {...s}>
          <path d="M44 70V40M44 40q14-14 28 0v30M72 40q14-14 28 0v30M100 40q14-14 28 0v30M128 40q14-14 28 0v30" />
          <path d="M40 70h120" />
          <path d="M70 84q30 8 60 0l6-6M130 84l-4 6" />
          <path d="M40 94q10-4 20 0t20 0 20 0 20 0 20 0 20 0" />
        </g>
      );
    case 'beach': // 海滩：太阳、伞、浪
      return (
        <g {...s}>
          <circle cx="140" cy="30" r="10" />
          <path d="M140 12v-4M140 52v-4M122 30h-4M162 30h-4" />
          <path d="M64 56q20-20 40 0zM84 46v40" />
          <path d="M36 86q10-6 20 0t20 0 20 0 20 0 20 0 20 0 20 0M40 94q10-5 20 0t20 0 20 0 20 0 20 0 20 0" />
        </g>
      );
    case 'food': // 用餐：一碗面和一个葡挞
      return (
        <g {...s}>
          <path d="M52 66h56q-4 24-28 24T52 66z" />
          <path d="M66 58q4-8 0-14M80 58q4-8 0-14M94 58q4-8 0-14" />
          <path d="M104 46l24 22" />
          <path d="M118 80a16 7 0 0 0 32 0l-3-10h-26z" />
          <ellipse cx="134" cy="70" rx="13" ry="4" />
        </g>
      );
    case 'suitcase': // 订单：行李箱
      return (
        <g {...s}>
          <rect x="70" y="40" width="60" height="48" rx="6" />
          <path d="M88 40v-8h24v8M84 40v48M116 40v48" />
          <circle cx="80" cy="92" r="3" />
          <circle cx="120" cy="92" r="3" />
        </g>
      );
  }
}

/** 瓷砖边框 + 波浪石子路 + 线描 */
export function TileArt({
  glyph,
  tint,
  label,
  className,
  wide = false,
}: {
  glyph: Glyph;
  tint: string;
  label: string;
  className?: string;
  /** 横幅模式：背景向两侧延伸，放进很宽或很窄的框里时，图案也能完整居中显示 */
  wide?: boolean;
}) {
  const x0 = wide ? -150 : 0;
  const w = wide ? 500 : 200;
  return (
    <svg
      viewBox={`${x0} 0 ${w} 120`}
      className={className}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      preserveAspectRatio="xMidYMid slice"
    >
      <rect x={x0} width={w} height="120" fill={tint} />
      {/* 瓷砖四角的四分之一圆花饰 */}
      <g fill="none" stroke={BLUE} strokeOpacity="0.35" strokeWidth="1.5">
        {(wide ? [-150, 350] : [0, 200]).map((x) => {
          const L = x <= 0;
          const a = (r: number) => (L ? `M${x} ${r}a${r} ${r} 0 0 0 ${r}-${r}M${x} ${120 - r}a${r} ${r} 0 0 1 ${r} ${r}` : `M${x} ${r}a${r} ${r} 0 0 1-${r}-${r}M${x} ${120 - r}a${r} ${r} 0 0 0-${r} ${r}`);
          return <path key={x} d={`${a(18)}${a(10)}`} />;
        })}
      </g>
      <GlyphArt g={glyph} />
      {/* 议事亭前地式的波浪石子路 */}
      <path d={`M${x0} 108${' q12.5-7 25 0 t25 0'.repeat(w / 50)}V120H${x0}z`} fill={BLUE} fillOpacity="0.12" />
      <path d={`M${x0} 108${' q12.5-7 25 0 t25 0'.repeat(w / 50)}`} fill="none" stroke={BLUE} strokeOpacity="0.4" strokeWidth="1.2" />
    </svg>
  );
}

const PHOTOS = photos as Record<string, string>;

/** 景点封面：有团队照片就用照片，没有就用瓷砖插画 */
export function PlaceCover(props: {
  placeId?: string;
  area?: Place['area'];
  kind?: 'meal' | 'fixed';
  label: string;
  className?: string;
  wide?: boolean;
}) {
  const photo = props.placeId ? PHOTOS[props.placeId] : undefined;
  if (photo) return <img src={photo} alt={props.label} className={props.className} loading="lazy" />;
  const glyph: Glyph = props.kind === 'meal' ? 'food' : props.kind === 'fixed' ? 'suitcase' : (props.placeId && PLACE_GLYPH[props.placeId]) || 'square';
  const tint = props.kind ? AREA_TINT.none : AREA_TINT[props.area ?? 'peninsula-center'];
  return <TileArt glyph={glyph} tint={tint} label={props.label} className={props.className} wide={props.wide} />;
}

export function glyphFor(placeId?: string): Glyph {
  return (placeId && PLACE_GLYPH[placeId]) || 'square';
}

// ───────────────────────── 天际线（引导页、侧栏） ─────────────────────────
export function Skyline({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 200" className={className} role="img" aria-label="澳门天际线：东望洋灯塔、大三巴牌坊、妈阁庙、澳门旅游塔">
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
        {/* 东望洋山与灯塔 */}
        <path d="M10 160q70-70 150-56" />
        <path d="M86 112l3-34h10l3 34M88 78h14M91 78v-7h8v7M95 71v-5" />
        <path d="M78 62l-9-4M112 62l9-4" />
        {/* 大三巴 */}
        <path d="M200 160V112h84v48M210 112V94h64v18M222 94V80h40v14M222 80l20-16 20 16" />
        <path d="M214 160v-20a7 7 0 0 1 14 0v20M235 160v-24a7 7 0 0 1 14 0v24M256 160v-20a7 7 0 0 1 14 0v20" />
        <path d="M192 166h100M184 172h116" />
        {/* 妈阁庙屋顶 */}
        <path d="M330 130q40-16 80 0M326 132l6-4M414 132l-6-4M344 130v30M396 130v30M362 160v-16h16v16" />
        {/* 葡式街屋 */}
        <path d="M440 160V118h30v42M470 160V108h34v52M448 128h14v10h-14zM480 120h14v10h-14z" />
        {/* 旅游塔 */}
        <path d="M560 20v24M556 44h8l3 116h-14z" />
        <ellipse cx="560" cy="54" rx="18" ry="5" />
        <path d="M542 54v7q18 6 36 0v-7" />
        {/* 海浪 */}
        <path d="M0 184q20-9 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0" strokeOpacity="0.7" />
        <path d="M20 196q20-8 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0" strokeOpacity="0.4" />
      </g>
    </svg>
  );
}

// ───────────────────────── 助手头像 ─────────────────────────
/**
 * 澳伴 Logo：蓝底圆角方块，中间是白色的大三巴牌坊剪影，脚下是议事亭前地的波浪石子路，
 * 右上角一弯月牙（澳门夜色 / 旅途陪伴）。inverse 时白底蓝图，用在深色背景上。
 * maskable：去掉圆角、图形缩进安全区，给 PWA 图标用。
 */
export function Mascot({ size = 32, inverse = false, maskable = false }: { size?: number; inverse?: boolean; maskable?: boolean }) {
  const id = inverse ? 'aoLogoI' : 'aoLogo';
  const fg = inverse ? BLUE : '#fff';
  const hole = inverse ? '#fff' : '#1d55ad';
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden style={{ flex: 'none' }} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={inverse ? '#ffffff' : '#2f7be8'} />
          <stop offset="1" stopColor={inverse ? '#e8effa' : '#123a7a'} />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <rect width="512" height="512" rx={maskable ? 0 : 116} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <rect width="512" height="512" fill={`url(#${id}-bg)`} />
        {/* 瓷砖角花 */}
        <g fill="none" stroke={fg} strokeOpacity="0.22" strokeWidth="10">
          <path d="M0 96a96 96 0 0 0 96-96M512 96a96 96 0 0 1-96-96" />
          <path d="M0 52a52 52 0 0 0 52-52M512 52a52 52 0 0 1-52-52" />
        </g>
        {/* 月牙 */}
        <path d="M398 96a46 46 0 1 0 34 74a38 38 0 1 1-34-74z" fill="#ffd36b" />
        <g transform={maskable ? 'translate(256 262) scale(0.8) translate(-256 -262)' : undefined}>
          {/* 大三巴牌坊：四层逐级收窄 + 山花 + 十字架 */}
          <g fill={fg}>
            <rect x="244" y="62" width="24" height="70" rx="5" />
            <rect x="220" y="82" width="72" height="22" rx="5" />
            <path d="M184 196 256 122 328 196Z" />
            <rect x="176" y="190" width="160" height="56" rx="6" />
            <rect x="150" y="240" width="212" height="66" rx="6" />
            <rect x="122" y="300" width="268" height="96" rx="8" />
            <rect x="96" y="392" width="320" height="18" rx="6" />
          </g>
          {/* 门洞和壁龛 */}
          <g fill={hole}>
            <path d="M236 396v-50a20 20 0 0 1 40 0v50z" />
            <path d="M158 396v-38a15 15 0 0 1 30 0v38zM324 396v-38a15 15 0 0 1 30 0v38z" />
            <path d="M190 296v-26a11 11 0 0 1 22 0v26zM245 296v-26a11 11 0 0 1 22 0v26zM300 296v-26a11 11 0 0 1 22 0v26z" />
            <path d="M246 236v-20a10 10 0 0 1 20 0v20z" />
            <circle cx="256" cy="170" r="11" />
          </g>
        </g>
        {/* 议事亭前地波浪石子路 */}
        <g fill="none" strokeLinecap="round" strokeWidth="16">
          <path d="M-20 446c40-26 80-26 120 0s80 26 120 0 80-26 120 0 80 26 120 0 80-26 120 0" stroke={fg} strokeOpacity="0.9" />
          <path d="M-20 488c40-26 80-26 120 0s80 26 120 0 80-26 120 0 80 26 120 0 80-26 120 0" stroke={fg} strokeOpacity="0.45" />
        </g>
      </g>
    </svg>
  );
}

// ───────────────────────── 澳门路线示意图 ─────────────────────────
const LAT0 = 22.22;
const LAT1 = 22.105;
const LNG0 = 113.52;
const LNG1 = 113.595;
const W = 260;
const H = 440;
const px = (lat: number, lng: number) => [((lng - LNG0) / (LNG1 - LNG0)) * W, ((LAT0 - lat) / (LAT0 - LAT1)) * H] as const;
const poly = (pts: [number, number][]) => pts.map(([la, ln]) => px(la, ln).map((v) => v.toFixed(1)).join(',')).join(' ');

const ISLANDS: { name: { zh: string; en: string }; pts: [number, number][]; label: [number, number] }[] = [
  {
    name: { zh: '澳门半岛', en: 'Peninsula' },
    pts: [[22.216, 113.546], [22.212, 113.556], [22.2, 113.561], [22.187, 113.561], [22.181, 113.552], [22.176, 113.54], [22.181, 113.529], [22.19, 113.526], [22.2, 113.532], [22.21, 113.537]],
    label: [22.207, 113.543],
  },
  {
    name: { zh: '氹仔', en: 'Taipa' },
    pts: [[22.169, 113.547], [22.171, 113.566], [22.166, 113.586], [22.156, 113.591], [22.151, 113.576], [22.152, 113.554], [22.158, 113.544]],
    label: [22.163, 113.575],
  },
  {
    name: { zh: '路氹', en: 'Cotai' },
    pts: [[22.151, 113.551], [22.151, 113.577], [22.135, 113.58], [22.133, 113.553]],
    label: [22.14, 113.571],
  },
  {
    name: { zh: '路环', en: 'Coloane' },
    pts: [[22.135, 113.544], [22.135, 113.586], [22.12, 113.587], [22.109, 113.571], [22.111, 113.547], [22.122, 113.539]],
    label: [22.127, 113.567],
  },
];

export interface MapPin {
  n: number;
  lat: number;
  lng: number;
  name: string;
  night?: boolean;
  /** 口岸：起点 / 终点用不同的标记 */
  port?: 'start' | 'end';
  /** 用餐点：黄色「餐」 */
  meal?: boolean;
}

/** 折线变平滑曲线（Catmull-Rom → 三次贝塞尔） */
function smooth(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return '';
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

/**
 * 澳门路线图（自动生成）：海面 + 三个岛 + 大桥，按顺序连成平滑路线、带方向箭头，
 * 图钉编号和地点名放在不重叠的位置；放不下的名字由图下方的列表补上。
 */
export function MacauMap({ pins, lang, className }: { pins: MapPin[]; lang: 'zh' | 'en'; className?: string }) {
  const pts = pins.map((p) => ({ ...p, xy: px(p.lat, p.lng) }));

  // 自动取景：把当天的地点框进画面，保持 4:5 竖幅
  const RATIO = 0.8;
  let vx = 0;
  let vy = 0;
  let vw = W;
  let vh = H;
  if (pts.length) {
    const xs = pts.map((p) => p.xy[0]);
    const ys = pts.map((p) => p.xy[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    vw = Math.max((Math.max(...xs) - Math.min(...xs)) * 1.35 + 40, ((Math.max(...ys) - Math.min(...ys)) * 1.3 + 36) * RATIO, 64);
    vw = Math.min(vw, W);
    vh = Math.min(vw / RATIO, H);
    vx = Math.min(Math.max(cx - vw / 2, 0), W - vw);
    vy = Math.min(Math.max(cy - vh / 2, 0), H - vh);
  }
  const k = vw / 200; // 让图钉和文字在任何缩放下都差不多大

  // 图钉防重叠
  const R = 7.5 * k;
  const placed: { x: number; y: number }[] = [];
  const shown = pts.map((p) => {
    let [x, y] = p.xy;
    for (let step = 0; step < 24 && placed.some((q) => Math.hypot(q.x - x, q.y - y) < R * 2.1); step++) {
      const ang = (step * Math.PI) / 3;
      const dist = R * 2.2 * (1 + Math.floor(step / 6));
      x = p.xy[0] + Math.cos(ang) * dist;
      y = p.xy[1] + Math.sin(ang) * dist;
    }
    placed.push({ x, y });
    return { ...p, x, y };
  });

  // 地点名：依次试右、左、上、下四个位置，和已放的名字、图钉都不重叠才放
  const FS = 7.2 * k;
  const boxes: { x: number; y: number; w: number; h: number }[] = shown.map((p) => ({ x: p.x - R, y: p.y - R, w: R * 2, h: R * 2 }));
  const hit = (b: { x: number; y: number; w: number; h: number }) =>
    b.x < vx + 2 * k || b.y < vy + 2 * k || b.x + b.w > vx + vw - 2 * k || b.y + b.h > vy + vh - 14 * k || boxes.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
  const labels = shown.map((p) => {
    const name = p.name.length > 9 ? `${p.name.slice(0, 8)}…` : p.name;
    const w = [...name].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 1 : 0.56), 0) * FS + 6 * k;
    const h = FS + 5 * k;
    const opts = [
      { x: p.x + R + 2 * k, y: p.y - h / 2 },
      { x: p.x - R - 2 * k - w, y: p.y - h / 2 },
      { x: p.x - w / 2, y: p.y - R - 2 * k - h },
      { x: p.x - w / 2, y: p.y + R + 2 * k },
    ];
    const b = opts.map((o) => ({ ...o, w, h })).find((o) => !hit(o));
    if (b) boxes.push(b);
    return b ? { ...b, name } : null;
  });

  const show = (i: (typeof ISLANDS)[number]) => {
    const [x, y] = px(...i.label);
    return x > vx && x < vx + vw && y > vy && y < vy + vh;
  };
  const line = shown.map((p) => ({ x: p.x, y: p.y }));
  const path = smooth(line);
  const mids = line.slice(1).map((b, i) => {
    const a = line[i];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, ang: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, len: Math.hypot(b.x - a.x, b.y - a.y) };
  });
  const bridge = (a: [number, number], b: [number, number]) => {
    const [x1, y1] = px(...a);
    const [x2, y2] = px(...b);
    return <line x1={x1} y1={y1} x2={x2} y2={y2} />;
  };

  return (
    <svg viewBox={`${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`} className={className} role="img" aria-label={lang === 'en' ? 'Route map of Macau' : '澳门路线图'}>
      <defs>
        <linearGradient id="mmSea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dcebfb" />
          <stop offset="1" stopColor="#c7ddf6" />
        </linearGradient>
        <linearGradient id="mmRoute" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f7be8" />
          <stop offset="1" stopColor="#123a7a" />
        </linearGradient>
        <filter id="mmShadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy={1.2 * k} stdDeviation={1.6 * k} floodColor="#123a7a" floodOpacity="0.18" />
        </filter>
      </defs>
      <rect x={vx} y={vy} width={vw} height={vh} fill="url(#mmSea)" />
      <g stroke="#fff" strokeOpacity="0.55" fill="none" strokeWidth={0.8 * k} strokeLinecap="round">
        {[20, 55, 95, 135, 175, 215, 255, 295, 335, 375, 415].map((y, i) => (
          <path key={y} d={`M${(i % 2) * 14 - 20} ${y}q10-4 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0`} />
        ))}
      </g>
      {/* 三座跨海大桥 */}
      <g stroke="#9fb6d6" strokeWidth={2.4 * k} strokeLinecap="round">
        {bridge([22.184, 113.545], [22.161, 113.55])}
        {bridge([22.187, 113.553], [22.165, 113.556])}
        {bridge([22.19, 113.56], [22.168, 113.566])}
      </g>
      <g filter="url(#mmShadow)">
        {ISLANDS.map((i) => (
          <polygon key={i.name.zh} points={poly(i.pts)} fill="#f8f6ef" stroke="#f8f6ef" strokeWidth={6 * k} strokeLinejoin="round" />
        ))}
      </g>
      {ISLANDS.map((i) =>
        show(i) ? (
          <text key={i.name.zh} x={px(...i.label)[0]} y={px(...i.label)[1]} fontSize={8 * k} fontWeight="700" letterSpacing={0.6 * k} fill="#8aa0bf" textAnchor="middle">
            {i.name[lang]}
          </text>
        ) : null,
      )}
      {line.length > 1 && (
        <>
          <path d={path} fill="none" stroke="#fff" strokeWidth={5.5 * k} strokeLinecap="round" strokeLinejoin="round" />
          <path d={path} fill="none" stroke="url(#mmRoute)" strokeWidth={3 * k} strokeLinecap="round" strokeLinejoin="round" />
          {mids
            .filter((m) => m.len > R * 3.2)
            .map((m, i) => (
              <path key={i} d={`M${-2.2 * k} ${-2.4 * k}L${2.4 * k} 0L${-2.2 * k} ${2.4 * k}`} transform={`translate(${m.x.toFixed(1)} ${m.y.toFixed(1)}) rotate(${m.ang.toFixed(0)})`} fill="none" stroke="#fff" strokeWidth={1.3 * k} strokeLinecap="round" strokeLinejoin="round" />
            ))}
        </>
      )}
      {shown.map((p, i) => {
        const lb = labels[i];
        return (
          <g key={`${p.n}-${p.name}-${i}`}>
            <title>{`${p.n || ''} ${p.name}`}</title>
            {(p.x !== p.xy[0] || p.y !== p.xy[1]) && <line x1={p.xy[0]} y1={p.xy[1]} x2={p.x} y2={p.y} stroke={INK} strokeOpacity="0.4" strokeWidth={0.8 * k} />}
            {p.port || p.meal ? (
              <>
                <circle cx={p.x} cy={p.y} r={p.meal ? R * 0.85 : R} fill={p.meal ? '#e3a72f' : p.port === 'start' ? '#2f8f6f' : '#c8372d'} stroke="#fff" strokeWidth={1.8 * k} />
                <text x={p.x} y={p.y + 2.6 * k} fontSize={(p.meal ? 6.5 : 7.5) * k} fontWeight="800" fill="#fff" textAnchor="middle">
                  {p.meal ? (lang === 'en' ? 'F' : '餐') : p.port === 'start' ? (lang === 'en' ? 'S' : '起') : lang === 'en' ? 'E' : '终'}
                </text>
              </>
            ) : (
              <>
                <circle cx={p.x} cy={p.y} r={R} fill={p.night ? INK : BLUE} stroke="#fff" strokeWidth={1.8 * k} />
                <text x={p.x} y={p.y + 2.8 * k} fontSize={8 * k} fontWeight="800" fill="#fff" textAnchor="middle">
                  {p.n}
                </text>
              </>
            )}
            {lb && (
              <g>
                <rect x={lb.x} y={lb.y} width={lb.w} height={lb.h} rx={lb.h / 2} fill="#fff" fillOpacity="0.94" stroke="#dbe3f0" strokeWidth={0.6 * k} />
                <text x={lb.x + lb.w / 2} y={lb.y + lb.h / 2 + FS * 0.36} fontSize={FS} fontWeight="600" fill={INK} textAnchor="middle">
                  {lb.name}
                </text>
              </g>
            )}
          </g>
        );
      })}
      <text x={vx + vw - 5 * k} y={vy + vh - 5 * k} fontSize={6.5 * k} fill={INK} fillOpacity="0.45" textAnchor="end">
        {lang === 'en' ? 'Generated by Aoban · not to scale' : '澳伴自动生成 · 示意图'}
      </text>
    </svg>
  );
}
