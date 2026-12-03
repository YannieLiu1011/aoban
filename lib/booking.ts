export interface BookingItem {
  title: string;
  dayIndex: number;
  time: string;
  address?: string;
}

/** 规则识别：酒店名 + 入住/退房；日期写成「第 N 天」或具体日期都可以 */
export function extractByRules(text: string): BookingItem[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const hotelLine = lines.find((l) => /(酒店|hotel|旅馆|民宿)\s*[:：]/i.test(l));
  const hotel = hotelLine?.split(/[:：]/).slice(1).join(':').trim();
  const dates: { line: string; d: Date | null; day: number | null }[] = lines.map((line) => {
    const nth = line.match(/第\s*(\d)\s*天/);
    const ymd = line.match(/(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})/);
    const md = line.match(/(\d{1,2})月(\d{1,2})日/);
    return {
      line,
      day: nth ? Number(nth[1]) - 1 : null,
      d: ymd ? new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3])) : md ? new Date(2000, Number(md[1]) - 1, Number(md[2])) : null,
    };
  });
  const first = dates.map((x) => x.d).filter(Boolean).sort((a, b) => a!.getTime() - b!.getTime())[0];
  const dayOf = (x: (typeof dates)[number]) => (x.day ?? (x.d && first ? Math.round((x.d.getTime() - first.getTime()) / 86400000) : 0));
  const timeOf = (line: string, def: string) => {
    const m = line.match(/(\d{1,2})[:：](\d{2})/);
    return m ? `${m[1].padStart(2, '0')}:${m[2]}` : def;
  };

  const out: BookingItem[] = [];
  const name = hotel || '酒店';
  for (const x of dates) {
    if (/入住|check-?\s?in/i.test(x.line)) out.push({ title: `入住 · ${name}`, dayIndex: dayOf(x), time: timeOf(x.line, '15:00') });
    else if (/退房|check-?\s?out/i.test(x.line)) out.push({ title: `退房 · ${name}`, dayIndex: dayOf(x), time: timeOf(x.line, '12:00') });
    else if (/船票|开船|航班|起飞|抵达|ferry|flight/i.test(x.line) && /\d{1,2}[:：]\d{2}/.test(x.line))
      out.push({ title: x.line.slice(0, 30), dayIndex: dayOf(x), time: timeOf(x.line, '09:00') });
  }
  return out;
}
